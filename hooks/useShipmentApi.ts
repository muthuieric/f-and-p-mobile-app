import { useAuth } from "@clerk/clerk-expo";
import { randomUUID } from "expo-crypto";
import { useMemo } from "react";
import { useLatest } from "./useLatest";
import { Config } from "@/constants/Config";
import { createRequest } from "@/lib/http";
import type { Fix } from "@/lib/locationQueue";
import { clearTaskCache } from "@/lib/taskCache";
import type { Earnings, Shipment, ShipmentStatus, TaskPage } from "@/types";

/** Identifies one action, so that sending it again later is safe, and says when it really happened. */
interface Once {
  key: string;
  at: string;
}

export function useShipmentApi() {
  // Clerk returns new functions on every render. Depending on them would make
  // every screen fetch again each time it draws.
  const auth = useLatest(useAuth());

  return useMemo(() => {
    const request = createRequest({
      baseUrl: Config.API_URL,
      getToken: (fresh) => auth.current.getToken({ skipCache: fresh }),
      newId: randomUUID,
      onSignedOut: () => void clearTaskCache().then(() => auth.current.signOut()),
    });
    const safeToRepeat = { retry: true }; // the server treats a repeat as already done

    return {
      getTasks: (scope: "active" | "done", q = "", cursor?: string | null) => {
        const query = Object.entries({ scope, q, cursor, limit: scope === "active" ? 100 : 25 })
          .filter(([, v]) => v)
          .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
          .join("&");
        return request<TaskPage>(`/drivers/tasks?${query}`);
      },
      getShipment: (id: string) => request<Shipment>(`/shipments/${encodeURIComponent(id)}`),
      accept: (id: string, { key, at }: Once) => request<Shipment>(`/shipments/${encodeURIComponent(id)}/accept`, { method: "POST", body: { occurredAt: at }, idempotencyKey: key, ...safeToRepeat }),
      updateStatus: (id: string, status: ShipmentStatus, failureReason: string | undefined, { key, at }: Once) =>
        request<Shipment>(`/shipments/${encodeURIComponent(id)}/secure`, { method: "PUT", body: { status, failureReason, occurredAt: at }, idempotencyKey: key, ...safeToRepeat }),
      submitSignature: (id: string, signature: string, { key, at }: Once) =>
        request<Shipment>(`/shipments/${encodeURIComponent(id)}/signature`, { method: "POST", body: { signature, occurredAt: at }, idempotencyKey: key, timeoutMs: 60_000, ...safeToRepeat }),
      submitPhoto: (id: string, photo: string, receivedBy: string, { key, at }: Once) =>
        request<Shipment>(`/shipments/${encodeURIComponent(id)}/photo`, { method: "POST", body: { photo, receivedBy, occurredAt: at }, idempotencyKey: key, timeoutMs: 60_000, ...safeToRepeat }),
      submitCode: (id: string, code: string) => request<Shipment>(`/shipments/${encodeURIComponent(id)}/verify-code`, { method: "POST", body: { code } }),
      requestPayment: (shipmentId: string, phoneNumber: string) =>
        request<{ checkoutRequestId: string; amount: number }>("/drivers/initiate-payment", { method: "POST", body: { shipmentId, phoneNumber } }),
      getEarnings: () => request<Earnings>("/drivers/earnings"),
      savePushToken: (token: string) => request("/drivers/push-token", { method: "POST", body: { token }, ...safeToRepeat }),
      removePushToken: (token: string) => request("/drivers/push-token", { method: "DELETE", body: { token } }),
      sendLocations: (points: Fix[]) => request("/locations/batch", { method: "POST", body: { points } }),
    };
  }, [auth]);
}
