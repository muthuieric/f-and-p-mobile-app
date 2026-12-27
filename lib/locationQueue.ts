export interface Fix {
  latitude: number;
  longitude: number;
  heading: number | null;
  speed: number | null;
  accuracy: number | null;
  recordedAt: string;
}

const MIN_DISTANCE_M = 25;
const MIN_INTERVAL_MS = 30_000;
const MAX_ACCURACY_M = 100;
const MAX_QUEUED = 1000; // at least 8 hours with no signal
const BATCH = 100; // the API's limit

export function distanceM(a: Pick<Fix, "latitude" | "longitude">, b: Pick<Fix, "latitude" | "longitude">) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Skips fixes that add nothing: barely moved and recent, or too inaccurate to place on a map. */
export function worthSending(fix: Fix, last: Fix | null) {
  if (!last) return true;
  const elapsed = Date.parse(fix.recordedAt) - Date.parse(last.recordedAt);
  if (elapsed <= 0) return false;
  if (elapsed >= MIN_INTERVAL_MS) return true;
  return (fix.accuracy ?? 0) <= MAX_ACCURACY_M && distanceM(last, fix) >= MIN_DISTANCE_M;
}

interface Deps {
  send: (points: Fix[]) => Promise<unknown>;
  load: () => Promise<string | null>;
  save: (value: string | null) => Promise<unknown>;
  /** True if sending again later can work, false if the server will never accept these points */
  canRetry: (error: unknown) => boolean;
}

/** Sends positions in order, and keeps them on the phone while there is no signal. */
export function createLocationQueue({ send, load, save, canRetry }: Deps) {
  let queue: Fix[] = [];
  let last: Fix | null = null;
  let stored = false;
  let flushing: Promise<void> | null = null;

  const ready = load()
    .then((raw) => {
      const saved = raw ? (JSON.parse(raw) as Fix[]) : [];
      stored = saved.length > 0;
      queue = [...saved, ...queue];
    })
    .catch(() => undefined);

  async function drain() {
    await ready;
    while (queue.length) {
      const batch = queue.slice(0, BATCH);
      try {
        await send(batch);
      } catch (error) {
        if (canRetry(error)) break;
      }
      const sent = new Set(batch);
      queue = queue.filter((fix) => !sent.has(fix));
    }
    if (queue.length || stored) {
      stored = queue.length > 0;
      await save(stored ? JSON.stringify(queue) : null).catch(() => undefined);
    }
  }
  const flush = () => (flushing ??= drain().finally(() => (flushing = null)));

  return {
    flush,
    async add(fix: Fix) {
      if (!worthSending(fix, last)) return false;
      last = fix;
      queue = [...queue, fix].slice(-MAX_QUEUED);
      await flush();
      return true;
    },
    get size() {
      return queue.length;
    },
  };
}
