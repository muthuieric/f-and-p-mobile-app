/** An API failure. `message` is always safe to show to the rider. */
export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  /** Repeat after a network failure. Only for reads, and writes the server treats as already done. */
  retry?: boolean;
  timeoutMs?: number;
  /** Set when the same write may be repeated later, even after a restart */
  idempotencyKey?: string;
}

interface Deps {
  baseUrl: string;
  getToken: (fresh: boolean) => Promise<string | null>;
  newId: () => string;
  onSignedOut?: () => void;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<unknown>;
}

const RETRYABLE = [0, 408, 429, 502, 503, 504];
const MAX_ATTEMPTS = 3;
// Clerk keeps trying for minutes without a signal, which would leave the rider waiting
const TOKEN_WAIT_MS = 8000;
const offline = () => new ApiError("No connection. Check your signal and try again.", 0, "NETWORK");

export function createRequest({ baseUrl, getToken, newId, onSignedOut, fetch: send = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }: Deps) {
  async function once(path: string, init: RequestInit, timeoutMs: number) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await send(`${baseUrl}${path}`, { ...init, signal: controller.signal });
      return { status: res.status, ok: res.ok, body: await res.json().catch(() => null) };
    } catch {
      return { status: 0, ok: false, body: null };
    } finally {
      clearTimeout(timer);
    }
  }

  async function readToken(fresh: boolean) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLong = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(offline()), TOKEN_WAIT_MS)));
    try {
      return await Promise.race([getToken(fresh), tooLong]);
    } catch {
      throw offline(); // the rider is still signed in, the session just can't be renewed yet
    } finally {
      clearTimeout(timer);
    }
  }

  return async function request<T>(path: string, { method = "GET", body, retry = method === "GET", timeoutMs = 20_000, idempotencyKey: givenKey }: RequestOptions = {}): Promise<T> {
    // The same key on every attempt, so a repeated write is only carried out once
    const idempotencyKey = method === "GET" ? undefined : (givenKey ?? newId());
    let refreshed = false;
    for (let attempt = 1; ; attempt++) {
      const token = await readToken(refreshed);
      if (!token) throw new ApiError("Please sign in again.", 401, "UNAUTHENTICATED");
      const res = await once(path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "X-Correlation-Id": newId(),
          ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }, timeoutMs);
      if (res.ok) return res.body as T;

      if (res.status === 401 && !refreshed) {
        refreshed = true; // tokens last a minute, so try a new one before signing the rider out
        continue;
      }
      if (res.status === 401) onSignedOut?.();
      if (retry && RETRYABLE.includes(res.status) && attempt < MAX_ATTEMPTS) {
        await sleep(400 * 2 ** attempt * (0.5 + Math.random() / 2));
        continue;
      }
      if (res.status === 0) throw offline();
      throw new ApiError(res.body?.detail ?? res.body?.error ?? "Something went wrong. Please try again.", res.status, res.body?.code ?? "UNKNOWN");
    }
  };
}

export const errorMessage = (error: unknown) => (error instanceof ApiError ? error.message : "Something went wrong. Please try again.");
