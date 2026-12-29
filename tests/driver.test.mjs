// Run with: node --test tests/   (Node 22.18 or newer; needs no packages)
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { due, mustCollect } from "../lib/due.ts";
import { formatWindow, weekLabel } from "../lib/format.ts";
import { JOB_STEPS, navigationUrl, nextStep, scanMatches, stepsDone } from "../lib/flow.ts";
import { nearestFirst } from "../lib/route.ts";
import { ApiError, createRequest, errorMessage } from "../lib/http.ts";
import { createLocationQueue, worthSending } from "../lib/locationQueue.ts";
import { createOutbox, summarize, verdict, withOutbox } from "../lib/outbox.ts";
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
  it("treats a session that can't be renewed as no connection, not as signed out", async () => {
    let signedOut = false;
    const request = createRequest({ baseUrl: "http://api", getToken: async () => { throw new Error("offline"); }, newId: () => "id", onSignedOut: () => { signedOut = true; }, fetch: async () => assert.fail("must not send") });
    await assert.rejects(request("/x"), { status: 0, code: "NETWORK" });
    assert.equal(signedOut, false);
  });
  it("keeps the key it was given", async () => {
    const { request, calls } = setup([200, {}]);
    await request("/x", { method: "POST", body: {}, idempotencyKey: "scan-1" });
    assert.equal(calls[0].headers["Idempotency-Key"], "scan-1");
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

describe("order of stops", () => {
  const job = (id, status, pickup, dest) => ({ id, status, pickupLat: pickup ?? null, pickupLng: pickup == null ? null : 36.8, destLat: dest ?? null, destLng: dest == null ? null : 36.8 });
  const ids = (jobs) => jobs.map((j) => j.id).join("");
  const here = { latitude: -1.3, longitude: 36.8 };
  it("goes to the closest next stop each time", () => {
    // c is a pickup, so its far-away destination doesn't matter yet
    const jobs = [job("a", "In Transit", -1.3, -1.2), job("b", "In Transit", null, -1.29), job("c", "Pending", -1.25, -1.0)];
    assert.equal(ids(nearestFirst(jobs, here)), "bca");
    assert.equal(ids(jobs), "abc"); // the original list is left alone
  });
  it("puts jobs that aren't on the map last, in their own order", () => {
    assert.equal(ids(nearestFirst([job("x", "Pending"), job("a", "Collected", null, -1.2), job("y", "Pending")], here)), "axy");
    assert.deepEqual(nearestFirst([], here), []);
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

describe("outbox", () => {
  const A = { id: "a", trackingNumber: "FPA" };
  const B = { id: "b", trackingNumber: "FPB" };
  const scan = (status) => ({ kind: "status", status });
  const offline = () => new ApiError("No connection", 0, "NETWORK");

  /** A phone with a disk, and a server that `reply` controls. */
  const phone = () => {
    const p = { disk: new Map(), log: [], reply: async () => ({}), ids: 0 };
    p.start = () => createOutbox({
      send: async (e) => {
        const answer = await p.reply(e);
        p.log.push(`${e.trackingNumber}:${e.action.status ?? e.action.kind}`);
        return { id: e.shipmentId, updatedAt: "2026-01-02T00:00:00Z", ...answer };
      },
      storage: {
        load: async () => [...p.disk.values()].map((v) => JSON.parse(v)).sort((a, b) => a.order - b.order),
        put: async (e) => { if (p.full) throw new Error("disk full"); p.disk.set(e.id, JSON.stringify(e)); },
        remove: async (id) => { p.disk.delete(id); },
      },
      newId: () => `id-${++p.ids}`,
      now: () => new Date("2026-01-01T10:00:00Z"),
      waitMs: 30,
    });
    return p;
  };

  it("keeps a whole delivery through a restart, then sends it in order", async () => {
    const p = phone();
    p.reply = async () => { throw offline(); };
    const before = p.start();
    for (const action of [{ kind: "accept" }, scan("Collected"), scan("Warehouse"), scan("In Transit"), { kind: "signature", signature: "png" }]) {
      assert.equal(await before.perform(A, action), "waiting");
    }
    assert.equal(p.disk.size, 5);
    const keys = [];
    p.reply = async (e) => { keys.push(e.id); assert.equal(e.at, "2026-01-01T10:00:00.000Z"); };
    const after = p.start();
    await after.flush();
    assert.deepEqual(p.log, ["FPA:accept", "FPA:Collected", "FPA:Warehouse", "FPA:In Transit", "FPA:signature"]);
    assert.deepEqual(keys, ["id-1", "id-2", "id-3", "id-4", "id-5"]);
    assert.equal(p.disk.size, 0);
  });

  it("repeats with the same key when the answer was lost", async () => {
    const p = phone();
    const keys = [];
    p.reply = async (e) => { keys.push(e.id); if (keys.length === 1) throw offline(); };
    const box = p.start();
    assert.equal(await box.perform(A, scan("Collected")), "waiting");
    assert.equal(await box.perform(A, scan("Collected")), "sent"); // an impatient second scan
    assert.deepEqual(keys, ["id-1", "id-1"]);
  });

  it("doesn't let one job hold up another, and never sends past a refusal", async () => {
    const p = phone();
    p.reply = async () => { throw offline(); };
    const box = p.start();
    await box.perform(A, scan("Collected"));
    await box.perform(A, scan("Warehouse"));
    await box.perform(B, scan("Collected"));
    p.reply = async (e) => { if (e.shipmentId === "a") throw new ApiError("Shipment not found.", 404, "NOT_FOUND"); };
    await box.flush();
    assert.deepEqual(p.log, ["FPB:Collected"]);
    const { waiting, problems } = summarize(box.getState().entries);
    assert.equal(waiting, 0);
    assert.match(problems[0].message, /no longer yours/);
    // The refusal is still there after a restart
    const again = p.start();
    await again.flush();
    assert.equal(summarize(again.getState().entries).problems.length, 1);
    p.reply = async () => ({});
    await again.retry("a");
    assert.deepEqual(p.log.slice(1), ["FPA:Collected", "FPA:Warehouse"]);
    assert.equal(p.disk.size, 0);
  });

  it("carries on with other jobs after a server fault, and keeps the work", async () => {
    const p = phone();
    p.reply = async (e) => { if (e.shipmentId === "a") throw new ApiError("x", 500, "INTERNAL_ERROR"); };
    const box = p.start();
    assert.equal(await box.perform(A, scan("Collected")), "waiting");
    assert.equal(await box.perform(B, scan("Collected")), "sent");
    assert.equal(p.disk.size, 1);
  });

  it("tells the rider at once about a refusal, and leaves nothing behind", async () => {
    const p = phone();
    p.reply = async () => { throw new ApiError("Can't do that.", 409, "INVALID_TRANSITION"); };
    const box = p.start();
    await assert.rejects(box.perform(A, scan("Collected")), { message: "Can't do that." });
    assert.equal(p.disk.size, 0);
    assert.equal(box.getState().entries.length, 0);
  });

  it("doesn't keep the rider waiting on a slow connection", async () => {
    const p = phone();
    let answer;
    p.reply = () => new Promise((resolve) => (answer = resolve));
    const box = p.start();
    assert.equal(await box.perform(A, scan("Collected")), "waiting");
    answer({});
    await box.flush();
    assert.equal(p.disk.size, 0);
  });

  it("never claims to have saved what it couldn't", async () => {
    const p = phone();
    p.full = true;
    const box = p.start();
    await assert.rejects(box.perform(A, scan("Collected")), { code: "STORAGE" });
    assert.equal(box.getState().entries.length, 0);
  });

  it("stops sending once the rider has changed", async () => {
    const p = phone();
    p.reply = async () => { throw offline(); };
    const box = p.start();
    await box.perform(A, scan("Collected"));
    p.reply = async () => assert.fail("sent as somebody else");
    box.stop();
    await box.flush();
    assert.equal(p.disk.size, 1);
  });

  it("saves a delivery photo with the name of who took it", async () => {
    const p = phone();
    p.reply = async () => { throw offline(); };
    const box = p.start();
    await box.perform(A, { kind: "photo", photo: "jpg", receivedBy: "Guard" });
    const shown = withOutbox({ id: "a", status: "In Transit", updatedAt: "2026-01-01T00:00:00Z" }, box.getState());
    assert.deepEqual([shown.status, shown.podMethod, shown.receivedBy], ["Delivered", "photo", "Guard"]);
  });

  it("sorts failures into offline, later and refused", () => {
    const of = (status, code = "X") => verdict(new ApiError("", status, code));
    assert.deepEqual([of(0), of(401), of(429), of(503), of(409, "REQUEST_IN_PROGRESS"), of(409), of(404)], ["offline", "offline", "offline", "later", "later", "refused", "refused"]);
  });

  it("shows the job as the rider left it", () => {
    const job = { id: "a", status: "Pending", acceptedAt: null, updatedAt: "2026-01-01T00:00:00Z" };
    const entry = (action, extra) => ({ id: action.kind, order: 1, shipmentId: "a", trackingNumber: "FPA", at: "2026-01-01T10:00:00Z", action, ...extra });
    const entries = [entry({ kind: "accept" }), entry(scan("Collected"))];
    assert.equal(withOutbox(job, { entries, sent: {} }).status, "Collected");
    assert.equal(withOutbox(job, { entries: [entry(scan("Collected"), { problem: "no" })], sent: {} }).status, "Pending");
    assert.equal(withOutbox({ ...job, id: "z" }, { entries, sent: {} }).status, "Pending");
    // The newest answer wins, whether it came from the outbox or a reload
    const sent = { a: { ...job, status: "Warehouse", updatedAt: "2026-01-02T00:00:00Z" } };
    assert.equal(withOutbox(job, { entries: [], sent }).status, "Warehouse");
    assert.equal(withOutbox({ ...job, updatedAt: "2026-01-03T00:00:00Z" }, { entries: [], sent }).status, "Pending");
  });
});

describe("money to collect", () => {
  const job = { paymentMethod: "COD", paymentStatus: "Pending", status: "In Transit", amountDue: "300" };
  it("asks for the price at the door on cash-on-delivery jobs only", () => {
    assert.equal(mustCollect(job), 300);
    assert.equal(mustCollect({ ...job, paymentStatus: "Failed" }), 300);
    assert.equal(mustCollect({ ...job, amountDue: null }), 0); // to collect, but not priced yet
    assert.equal(mustCollect({ ...job, paymentStatus: "Paid" }), null);
    assert.equal(mustCollect({ ...job, paymentMethod: "Prepaid" }), null);
    assert.equal(mustCollect({ ...job, status: "Failed" }), null);
  });
  it("adds the shop's money, whoever pays for delivery", () => {
    const goods = { goodsAmount: 2000, goodsStatus: "None" };
    assert.equal(mustCollect({ ...job, ...goods }), 2300);
    for (const paymentMethod of ["Deduct", "Account"]) assert.deepEqual(due({ ...job, ...goods, paymentMethod }), { fee: 0, goods: 2000, total: 2000, anything: true });
    assert.equal(mustCollect({ ...job, ...goods, goodsStatus: "Paid", paymentMethod: "Deduct" }), null);
    // A prepaid job that isn't paid yet: the rider's prompt covers both, as in the API
    assert.equal(due({ ...job, ...goods, paymentMethod: "Prepaid" }).total, 2300);
  });
  it("asks for nothing on a monthly account", () => assert.equal(due({ ...job, paymentMethod: "Account" }).anything, false));
});

describe("dates", () => {
  it("shows agreed times by Nairobi's clock", () => {
    const now = new Date("2026-06-10T05:00:00Z");
    assert.equal(formatWindow("2026-06-10T13:00:00Z", "2026-06-10T17:00:00Z", now), "Today, 16:00 to 20:00");
    assert.equal(formatWindow("2026-06-12T05:00:00Z", "2026-06-12T09:00:00Z", now), "Fri 12 Jun, 08:00 to 12:00");
    assert.equal(formatWindow(null, null), null);
  });
  it("names weeks", () => assert.deepEqual([weekLabel("2026-06-08"), weekLabel("2026-06-29")], ["8 to 14 Jun", "29 Jun to 5 Jul"]));
});
