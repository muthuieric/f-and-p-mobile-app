// Run with: node --test tests/   (Node 22.18 or newer; needs no packages)
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { JOB_STEPS, mustCollect, navigationUrl, nextStep, scanMatches, stepsDone } from "../lib/flow.ts";
import { ApiError, createRequest, errorMessage } from "../lib/http.ts";
import { createLocationQueue, worthSending } from "../lib/locationQueue.ts";
import { forgetPushToken, rememberPushToken } from "../lib/pushToken.ts";

const fix = (seconds, latitude = -1.28, extra = {}) => ({ latitude, longitude: 36.82, heading: null, speed: null, accuracy: 10, recordedAt: new Date(1_700_000_000_000 + seconds * 1000).toISOString(), ...extra });

describe("location throttle", () => {
  it("skips small, recent movements", () => {
    assert.equal(worthSending(fix(10), fix(0)), false);
    assert.equal(worthSending(fix(10, -1.281), fix(0)), true); // about 110 m
    assert.equal(worthSending(fix(30), fix(0)), true);
  });
  it("skips inaccurate jumps and fixes that are out of order", () => {
    assert.equal(worthSending(fix(10, -1.29, { accuracy: 900 }), fix(0)), false);
    assert.equal(worthSending(fix(0, -1.29), fix(10)), false);
  });
});

describe("location queue", () => {
  const setup = (saved = null) => {
    const s = { online: true, sent: [], disk: saved, reject: false };
    s.make = () => createLocationQueue({
      send: async (points) => {
        if (s.reject) throw new ApiError("bad", 400, "X");
        if (!s.online) throw new ApiError("offline", 0, "NETWORK");
        s.sent.push(...points);
      },
      load: async () => s.disk,
      save: async (v) => { s.disk = v; },
      canRetry: (e) => e.status !== 400,
    });
    return s;
  };

  it("keeps points while offline, survives a restart, then sends them in order", async () => {
    const s = setup();
    s.online = false;
    const before = s.make();
    await before.add(fix(0));
    await before.add(fix(60));
    assert.equal(before.size, 2);
    s.online = true;
    const after = s.make();
    await after.add(fix(120));
    assert.deepEqual(s.sent.map((p) => p.recordedAt), [fix(0), fix(60), fix(120)].map((p) => p.recordedAt));
    assert.equal(s.disk, null);
  });

  it("sends a long backlog in batches the API accepts", async () => {
    const s = setup(JSON.stringify(Array.from({ length: 250 }, (_, i) => fix(i * 60))));
    const queue = s.make();
    await queue.flush();
    assert.equal(s.sent.length, 250);
  });

  it("drops points the server will never accept, so they can't block new ones", async () => {
    const s = setup();
    s.reject = true;
    const queue = s.make();
    await queue.add(fix(0));
    assert.equal(queue.size, 0);
  });

  it("does not lose a point recorded while another is being sent", async () => {
    const s = setup();
    const queue = s.make();
    await Promise.all([queue.add(fix(0)), queue.add(fix(60)), queue.add(fix(120))]);
    await queue.flush();
    assert.equal(s.sent.length, 3);
  });
});

describe("requests", () => {
  const setup = (...replies) => {
    const calls = [];
    let id = 0;
    const state = { signedOut: false, tokens: [] };
    const request = createRequest({
      baseUrl: "http://api",
      getToken: async (fresh) => (state.tokens.push(fresh), "t"),
      newId: () => `id-${++id}`,
      onSignedOut: () => { state.signedOut = true; },
      sleep: async () => {},
      fetch: async (url, init) => {
        calls.push({ url, headers: init.headers });
        const [status, body] = replies.shift();
        if (!status) throw new TypeError("Network request failed");
        return new Response(JSON.stringify(body ?? {}), { status });
      },
    });
    return { request, calls, state };
  };

  it("retries a safe write with the same idempotency key", async () => {
    const { request, calls } = setup([0], [503], [200, { ok: 1 }]);
    assert.deepEqual(await request("/x", { method: "PUT", body: {}, retry: true }), { ok: 1 });
    assert.equal(new Set(calls.map((c) => c.headers["Idempotency-Key"])).size, 1);
    assert.equal(new Set(calls.map((c) => c.headers["X-Correlation-Id"])).size, 3);
  });
  it("does not repeat a payment", async () => {
    const { request, calls } = setup([0], [200]);
    await assert.rejects(request("/pay", { method: "POST", body: {} }), { code: "NETWORK" });
    assert.equal(calls.length, 1);
  });
  it("tries a fresh token before signing out", async () => {
    const ok = setup([401], [200, {}]);
    await ok.request("/x");
    assert.deepEqual(ok.state, { signedOut: false, tokens: [false, true] });
    const bad = setup([401], [401]);
    await assert.rejects(bad.request("/x"), { status: 401 });
    assert.equal(bad.state.signedOut, true);
  });
  it("never shows raw errors", () => assert.equal(errorMessage(new Error("undefined is not an object")), "Something went wrong. Please try again."));
});

describe("delivery flow", () => {
  it("asks the rider to accept, then scan", () => {
    assert.equal(nextStep({ status: "Pending", acceptedAt: null }).kind, "accept");
    assert.equal(nextStep({ status: "Pending", acceptedAt: "x" }).to, "Collected");
  });
  it("requires proof before Delivered", () => {
    const step = nextStep({ status: "In Transit" });
    assert.equal(step.kind, "proof");
    assert.equal("to" in step, false);
  });
  it("offers nothing on a finished job", () => {
    assert.equal(nextStep({ status: "Delivered" }), null);
    assert.equal(nextStep({ status: "Failed" }), null);
  });
  it("counts finished steps in line with what the rider is asked to do", () => {
    const path = [{ status: "Pending", acceptedAt: null }, { status: "Pending", acceptedAt: "x" }, { status: "Collected" }, { status: "Warehouse" }, { status: "In Transit" }, { status: "Delivered" }];
    assert.deepEqual(path.map(stepsDone), [0, 1, 2, 3, 4, 5]);
    // A next step exists exactly while steps remain
    for (const s of path) assert.equal(nextStep(s) !== null, stepsDone(s) < JOB_STEPS.length);
  });
  it("warns about unpaid cash-on-delivery jobs only", () => {
    const job = { paymentMethod: "COD", paymentStatus: "Pending", status: "In Transit" };
    assert.equal(mustCollect(job), true);
    assert.equal(mustCollect({ ...job, paymentStatus: "Failed" }), true);
    assert.equal(mustCollect({ ...job, paymentStatus: "Paid" }), false);
    assert.equal(mustCollect({ ...job, paymentMethod: "Prepaid" }), false);
    assert.equal(mustCollect({ ...job, status: "Failed" }), false);
  });
  it("matches only the right label", () => {
    assert.equal(scanMatches(" fpabc123 ", "FPABC123"), true);
    assert.equal(scanMatches("https://x.test/track?number=FPABC123", "FPABC123"), true);
    assert.equal(scanMatches("FPABC1234", "FPABC123"), false);
  });
  it("navigates to coordinates when they are known", () => {
    assert.match(navigationUrl("Sarit", -1.26, 36.8), /destination=-1\.26%2C36\.8$/);
    assert.match(navigationUrl("Sarit Centre"), /destination=Sarit%20Centre$/);
  });
});

describe("sign-out", () => {
  it("removes this phone's alerts once, and carries on without a signal", async () => {
    const removed = [];
    rememberPushToken("t1");
    await forgetPushToken(async (t) => { removed.push(t); });
    await forgetPushToken(async (t) => { removed.push(t); });
    assert.deepEqual(removed, ["t1"]);
    rememberPushToken("t2");
    await forgetPushToken(async () => { throw new Error("offline"); });
  });
});
