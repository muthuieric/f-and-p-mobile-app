import { useAuth } from "@clerk/clerk-expo";
import { randomUUID } from "expo-crypto";
import { useMemo } from "react";
import { Config } from "@/constants/Config";
import { createRequest } from "@/lib/http";
import type { Fix } from "@/lib/locationQueue";
import { clearTaskCache } from "@/lib/taskCache";
import type { Shipment, ShipmentStatus, TaskPage } from "@/types";

export function useShipmentApi() {
  const { getToken, signOut } = useAuth();

  return useMemo(() => {
    const request = createRequest({
      baseUrl: Config.API_URL,
      getToken: (fresh) => getToken({ skipCache: fresh }),
      newId: randomUUID,
      onSignedOut: () => void clearTaskCache().then(() => signOut()),
    });
    const safeToRepeat = { retry: true }; // the server treats a repeat as already done

    return {
      getTasks: (scope: "active" | "done", q = "", cursor?: string | null) => {
        const query = Object.entries({ scope, q, cursor, limit: 25 })
          .filter(([, v]) => v)
          .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
          .join("&");
        return request<TaskPage>(`/drivers/tasks?${query}`);
      },
      getShipment: (id: string) => request<Shipment>(`/shipments/${id}`),
      accept: (id: string) => request<Shipment>(`/shipments/${id}/accept`, { method: "POST", body: {}, ...safeToRepeat }),
      updateStatus: (id: string, status: ShipmentStatus, failureReason?: string) =>
        request<Shipment>(`/shipments/${id}/secure`, { method: "PUT", body: { status, failureReason }, ...safeToRepeat }),
      submitSignature: (id: string, signature: string) =>
        request<Shipment>(`/shipments/${id}/signature`, { method: "POST", body: { signature }, timeoutMs: 60_000, ...safeToRepeat }),
      submitCode: (id: string, code: string) => request<Shipment>(`/shipments/${id}/verify-code`, { method: "POST", body: { code } }),
      requestPayment: (shipmentId: string, phoneNumber: string) =>
        request<{ checkoutRequestId: string; amount: number }>("/drivers/initiate-payment", { method: "POST", body: { shipmentId, phoneNumber } }),
      savePushToken: (token: string) => request("/drivers/push-token", { method: "POST", body: { token }, ...safeToRepeat }),
      removePushToken: (token: string) => request("/drivers/push-token", { method: "DELETE", body: { token } }),
      sendLocations: (points: Fix[]) => request("/locations/batch", { method: "POST", body: { points } }),
    };
  }, [getToken, signOut]);
}
