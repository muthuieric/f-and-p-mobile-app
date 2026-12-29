import { useAuth } from "@clerk/clerk-expo";
import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import { Config } from "@/constants/Config";
import { useLatest } from "./useLatest";

export interface PaymentUpdate {
  checkoutRequestId: string;
  status: "success" | "failed";
  receipt?: string;
  reason?: string;
}
interface Handlers {
  tasks_changed?: (e: { shipmentId?: string }) => void;
  payment_update?: (e: PaymentUpdate) => void;
  /** Also runs after a reconnect, to catch up on anything missed */
  connect?: () => void;
}
const EVENTS = ["tasks_changed", "payment_update", "connect"] as const;

let socket: Socket | null = null;
let users = 0;
let readToken: () => Promise<string | null> = async () => null;

function open() {
  const s = io(Config.SERVER_URL, {
    transports: ["websocket"],
    // Called on every connection attempt, because tokens only last a minute
    auth: (cb) => void readToken().then((token) => cb(token ? { token } : {}), () => cb({})),
  });
  const retry = () => setTimeout(() => socket === s && !s.connected && s.connect(), 5000);
  // Socket.IO doesn't reconnect by itself after the server refuses or drops a client
  s.on("connect_error", () => !s.active && retry());
  s.on("disconnect", (reason) => reason === "io server disconnect" && retry());
  return s;
}

/** Live events for the signed-in rider, over one shared connection. */
export function useRealtime(handlers: Handlers) {
  const { getToken, isSignedIn } = useAuth();
  const latest = useLatest(handlers);
  const token = useLatest(getToken); // a new function on every render

  useEffect(() => {
    if (!isSignedIn) return;
    readToken = () => token.current();
    users++;
    const s = (socket ??= open());
    const bound = EVENTS.map((name) => [name, (payload: never) => latest.current[name]?.(payload)] as const);
    bound.forEach(([name, fn]) => s.on(name, fn as (payload: unknown) => void));
    return () => {
      bound.forEach(([name, fn]) => s.off(name, fn as (payload: unknown) => void));
      if (--users === 0) {
        s.disconnect();
        socket = null;
      }
    };
  }, [isSignedIn, latest, token]);
}
