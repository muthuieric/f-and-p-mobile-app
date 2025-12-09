import { useAuth } from "@clerk/clerk-expo";
import { Config } from "@/constants/Config";
import { Shipment } from "@/types";

export const useShipmentApi = () => {
  const { getToken, signOut } = useAuth();

  const authenticatedFetch = async (endpoint: string, options: RequestInit = {}) => {
    try {
      const token = await getToken();
      
      if (!token) {
        console.log("⚠️ [API] No token found, skipping fetch.");
        return { ok: false, status: 401, json: async () => ({}) } as Response;
      }

      const res = await fetch(`${Config.API_URL}${endpoint}`, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
          ...options.headers,
        },
      });

      if (res.status === 401) {
        console.log("❌ [API] Session expired, signing out.");
        await signOut();
        return { ok: false, status: 401, json: async () => ({}) } as Response;
      }

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Server Error: ${res.status}`);
      }

      return res;
    } catch (error: any) {
      console.error(`API Error [${endpoint}]:`, error);
      throw error;
    }
  };

  return {
    getDriverTasks: async () => {
      const res = await authenticatedFetch("/drivers");
      if (!res.ok) return { tasks: [], driverId: null };
      
      const tasks = await res.json();
      const driverId = res.headers.get("X-Driver-ID");
      return { tasks: tasks as Shipment[], driverId };
    },

    getShipmentDetails: async (id: string) => {
      const res = await authenticatedFetch(`/shipments/${id}`);
      if (!res.ok) throw new Error("Could not fetch details");
      return (await res.json()) as Shipment;
    },

    updateStatus: async (id: string, status: string, failureReason?: string) => {
      const body = { 
        status,
        ...(failureReason && { failureReason }) 
      };

      console.log("📤 Sending Update Body:", JSON.stringify(body));

      const res = await authenticatedFetch(`/shipments/${id}/secure`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      return await res.json();
    },

    // --- NEW: INITIATE PAYMENT ---
    initiatePayment: async (shipmentId: string, phoneNumber: string, amount: number) => {
      console.log(`💸 Initiating Payment for ${shipmentId} on ${phoneNumber}`);
      
      const res = await authenticatedFetch("/drivers/initiate-payment", {
        method: "POST",
        body: JSON.stringify({
          shipmentId,
          phoneNumber,
          amount
        }),
      });
      // Returns { success: true, checkoutRequestId: "..." }
      return await res.json();
    },

    uploadSignature: async (id: string, trackingNumber: string, signatureBase64: string) => {
      const cleanSignature = signatureBase64.replace("data:image/png;base64,", "");
      
      const res = await authenticatedFetch(`/shipments/${id}/signature`, {
        method: "POST",
        body: JSON.stringify({
          signature: `data:image/png;base64,${cleanSignature}`,
          trackingNumber,
        }),
      });
      return await res.json();
    }
  };
};