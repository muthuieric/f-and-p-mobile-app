import { randomUUID } from "expo-crypto";
import { createContext, use, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { AppState } from "react-native";
import { createOutbox, type Entry, type Outbox, type OutboxState } from "@/lib/outbox";
import { outboxStorage } from "@/lib/outboxStorage";
import { useRealtime } from "./useRealtime";
import { useShipmentApi } from "./useShipmentApi";

const RETRY_MS = 20_000;
const EMPTY: OutboxState = { entries: [], sent: {} };
const NO_STORE = { subscribe: () => () => undefined, getState: () => EMPTY };

const OutboxContext = createContext<Outbox | null>(null);

/** Sends the rider's saved work whenever there may be a signal again. */
export function OutboxProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const api = useShipmentApi();
  const outbox = useMemo(() => {
    if (!userId) return null;
    const send = ({ id, shipmentId, action, at }: Entry) => {
      const once = { key: id, at };
      if (action.kind === "accept") return api.accept(shipmentId, once);
      if (action.kind === "signature") return api.submitSignature(shipmentId, action.signature, once);
      if (action.kind === "photo") return api.submitPhoto(shipmentId, action.photo, action.receivedBy, once);
      return api.updateStatus(shipmentId, action.status, action.failureReason, once);
    };
    return createOutbox({ send, storage: outboxStorage(userId), newId: randomUUID });
  }, [userId, api]);

  useEffect(() => {
    if (!outbox) return;
    outbox.start();
    const timer = setInterval(() => outbox.getState().entries.length > 0 && void outbox.flush(), RETRY_MS);
    const appState = AppState.addEventListener("change", (s) => s === "active" && void outbox.flush());
    return () => {
      clearInterval(timer);
      appState.remove();
      outbox.stop();
    };
  }, [outbox]);
  // Live events reconnecting is the earliest sign that the signal is back
  useRealtime({ connect: () => void outbox?.flush() });

  return <OutboxContext value={outbox}>{children}</OutboxContext>;
}

export function useOutbox() {
  const outbox = use(OutboxContext);
  const { subscribe, getState } = outbox ?? NO_STORE;
  return { outbox, state: useSyncExternalStore(subscribe, getState, getState) };
}
