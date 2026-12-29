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

  return async function request<T>(path: string, { method = "GET", body, retry = method === "GET", timeoutMs = 20_000 }: RequestOptions = {}): Promise<T> {
    // The same key on every attempt, so a repeated write is only carried out once
    const idempotencyKey = method === "GET" ? undefined : newId();
    let refreshed = false;
    for (let attempt = 1; ; attempt++) {
      const token = await getToken(refreshed);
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
      if (res.status === 0) throw new ApiError("No connection. Check your signal and try again.", 0, "NETWORK");
      throw new ApiError(res.body?.detail ?? res.body?.error ?? "Something went wrong. Please try again.", res.status, res.body?.code ?? "UNKNOWN");
    }
  };
}

export const errorMessage = (error: unknown) => (error instanceof ApiError ? error.message : "Something went wrong. Please try again.");
