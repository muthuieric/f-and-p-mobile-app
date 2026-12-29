import type { Shipment } from "@/types";
import { ApiError } from "./http.ts";

/** Something the rider did to a job, in the order it happened. */
export type Action =
  | { kind: "accept" }
  | { kind: "status"; status: "Collected" | "Warehouse" | "In Transit" | "Failed"; failureReason?: string }
  | { kind: "signature"; signature: string }
  | { kind: "photo"; photo: string; receivedBy: string };

export interface Entry {
  id: string; // also the Idempotency-Key, so sending twice does it once
  order: number;
  shipmentId: string;
  trackingNumber: string;
  action: Action;
  at: string;
  /** Why the server refused it. Later entries for the same job wait behind it. */
  problem?: string;
}

export interface OutboxState {
  entries: readonly Entry[];
  /** The server's answers, newest per job, until the lists are loaded again */
  sent: Readonly<Record<string, Shipment>>;
}
export type Outcome = "sent" | "waiting";

export interface OutboxStorage {
  load: () => Promise<Entry[]>;
  put: (entry: Entry) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
}

interface Deps {
  send: (entry: Entry) => Promise<Shipment>;
  storage: OutboxStorage;
  newId: () => string;
  now?: () => Date;
  /** How long the rider waits for an answer before being told it is saved */
  waitMs?: number;
}

type Verdict = "offline" | "later" | "refused";
/** What a failure means: no connection at all, a server fault, or an answer that will not change. */
export function verdict(error: unknown): Verdict {
  if (!(error instanceof ApiError)) return "later";
  if ([0, 401, 408, 429].includes(error.status)) return "offline";
  if (error.status >= 500 || error.code === "REQUEST_IN_PROGRESS") return "later";
  return "refused";
}

const refusal = (error: ApiError) => (error.status === 404 ? "This job is no longer yours. Tell dispatch what you did." : error.message);
const sameAction = (a: Action, b: Action) => a.kind === b.kind && (a.kind !== "status" || a.status === (b as typeof a).status);
const byOrder = (a: Entry, b: Entry) => a.order - b.order;

/** Keeps the rider's work on the phone until the server has confirmed it. */
export function createOutbox({ send, storage, newId, now = () => new Date(), waitMs = 5000 }: Deps) {
  let state: OutboxState = { entries: [], sent: {} };
  let running: Promise<void> | null = null;
  let again = false;
  let stopped = false;
  const listeners = new Set<() => void>();
  const set = (next: Partial<OutboxState>) => {
    state = { ...state, ...next };
    listeners.forEach((fn) => fn());
  };
  const without = (id: string) => state.entries.filter((e) => e.id !== id);

  const ready = storage.load().then(
    (saved) => saved.length > 0 && set({ entries: [...saved, ...state.entries].sort(byOrder) }),
    () => undefined,
  );

  async function drop(id: string) {
    await storage.remove(id).catch(() => undefined); // sending it again later does no harm
    set({ entries: without(id) });
  }

  /** One pass, oldest first. A job that can't move doesn't hold up the others. */
  async function pass() {
    const held = new Set(state.entries.filter((e) => e.problem).map((e) => e.shipmentId));
    while (!stopped) {
      const entry = state.entries.find((e) => !held.has(e.shipmentId));
      if (!entry) return;
      try {
        const shipment = await send(entry);
        await storage.remove(entry.id).catch(() => undefined);
        // Together, so the screen never shows the job going back a step
        set({ entries: without(entry.id), sent: { ...state.sent, [entry.shipmentId]: shipment } });
      } catch (error) {
        const why = verdict(error);
        if (why === "offline") return;
        held.add(entry.shipmentId);
        if (why === "later" || !state.entries.some((e) => e.id === entry.id)) continue; // the rider may have removed it
        const blocked = { ...entry, problem: refusal(error as ApiError) };
        await storage.put(blocked).catch(() => undefined);
        set({ entries: state.entries.map((e) => (e.id === entry.id ? blocked : e)) });
      }
    }
  }

  function flush() {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        await ready;
        do {
          again = false;
          await pass();
        } while (again && !stopped);
      } finally {
        running = null;
      }
    })();
    return running;
  }

  return {
    flush,
    getState: () => state,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },

    /**
     * Saves the action, then tries to send it. Throws if it can't be saved, or
     * if the server refuses it while the rider is still looking at the screen.
     */
    async perform(shipment: Pick<Shipment, "id" | "trackingNumber">, action: Action): Promise<Outcome> {
      await ready;
      const last = state.entries.filter((e) => e.shipmentId === shipment.id).at(-1);
      let entry = last && !last.problem && sameAction(last.action, action) ? last : null;
      if (!entry) {
        entry = { id: newId(), order: (state.entries.at(-1)?.order ?? 0) + 1, shipmentId: shipment.id, trackingNumber: shipment.trackingNumber, action, at: now().toISOString() };
        const added = entry;
        set({ entries: [...state.entries, added] }); // before the write, so two quick taps get different places
        try {
          await storage.put(added);
        } catch {
          set({ entries: without(added.id) });
          throw new ApiError("This phone is out of storage, so nothing was saved. Free some space and try again.", 0, "STORAGE");
        }
      }
      const { id } = entry;
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([flush(), new Promise((resolve) => (timer = setTimeout(resolve, waitMs)))]);
      clearTimeout(timer);

      const left = state.entries.find((e) => e.id === id);
      if (!left) return "sent";
      if (!left.problem) return "waiting";
      await drop(id);
      throw new ApiError(left.problem, 409, "REFUSED");
    },

    /** Sends a refused job again. */
    async retry(shipmentId: string) {
      const entries = state.entries.map((e) => (e.shipmentId === shipmentId && e.problem ? { ...e, problem: undefined } : e));
      const changed = entries.filter((e, i) => e !== state.entries[i]);
      set({ entries });
      await Promise.all(changed.map((e) => storage.put(e).catch(() => undefined)));
      await flush();
    },

    /** Gives up on everything still waiting for one job. */
    async discard(shipmentId: string) {
      for (const e of state.entries.filter((x) => x.shipmentId === shipmentId)) await drop(e.id);
    },

    start() {
      stopped = false;
      void flush();
    },
    /** Must be called when the rider changes, so nothing is sent as somebody else. */
    stop() {
      stopped = true;
    },
  };
}
export type Outbox = ReturnType<typeof createOutbox>;

const applyAction = (s: Shipment, { action, at }: Entry): Shipment => {
  switch (action.kind) {
    case "accept":
      return { ...s, acceptedAt: s.acceptedAt ?? at };
    case "status":
      return { ...s, status: action.status, acceptedAt: s.acceptedAt ?? at, failureReason: action.failureReason ?? null };
    case "signature":
      return { ...s, status: "Delivered", podMethod: "signature", deliveredAt: at };
    case "photo":
      return { ...s, status: "Delivered", podMethod: "photo", receivedBy: action.receivedBy, deliveredAt: at };
  }
};

/** The job as the rider left it, including work the server hasn't confirmed yet. */
export function withOutbox(shipment: Shipment, { entries, sent }: OutboxState): Shipment {
  const answer = sent[shipment.id];
  const base = answer && Date.parse(answer.updatedAt) > Date.parse(shipment.updatedAt) ? { ...shipment, ...answer } : shipment;
  const mine = entries.filter((e) => e.shipmentId === shipment.id);
  // Once something was refused, only the server's version can be trusted
  return mine.some((e) => e.problem) ? base : mine.reduce(applyAction, base);
}

export interface OutboxSummary {
  waiting: number;
  problems: { shipmentId: string; trackingNumber: string; message: string }[];
}
export function summarize(entries: readonly Entry[], shipmentId?: string): OutboxSummary {
  const mine = shipmentId ? entries.filter((e) => e.shipmentId === shipmentId) : entries;
  const problems = mine.filter((e) => e.problem).map((e) => ({ shipmentId: e.shipmentId, trackingNumber: e.trackingNumber, message: e.problem! }));
  const blocked = new Set(problems.map((p) => p.shipmentId));
  return { waiting: mine.filter((e) => !blocked.has(e.shipmentId)).length, problems };
}
