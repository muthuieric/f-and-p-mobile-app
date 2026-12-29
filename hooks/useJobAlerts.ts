import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { rememberPushToken } from "@/lib/pushToken";
import { getPushToken } from "@/utils/registerPushNotifications";
import { useShipmentApi } from "./useShipmentApi";

/** Registers this phone for alerts about new and changed jobs, and opens the job when one is tapped. */
export function useJobAlerts(userId: string | null) {
  const router = useRouter();
  const { savePushToken } = useShipmentApi();

  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let state: "idle" | "busy" | "done" = "idle";
    const register = async () => {
      if (state !== "idle") return;
      state = "busy";
      try {
        const token = await getPushToken();
        if (stopped || !token) return;
        await savePushToken(token);
        if (stopped) return;
        rememberPushToken(token);
        state = "done";
      } catch {
        // Tried again the next time the app is opened
      } finally {
        if (state === "busy") state = "idle";
      }
    };
    void register();
    // The rider may have just allowed notifications in the phone's settings
    const appState = AppState.addEventListener("change", (s) => s === "active" && void register());
    return () => {
      stopped = true;
      appState.remove();
    };
  }, [userId, savePushToken]);

  useEffect(() => {
    if (!userId || Platform.OS === "web") return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      Notifications.clearLastNotificationResponse(); // or the next sign-in would open it again
      const id = response.notification.request.content.data?.shipmentId;
      if (typeof id === "string") router.navigate({ pathname: "/(tabs)/[id]", params: { id } });
      else router.navigate("/(tabs)");
    };
    open(Notifications.getLastNotificationResponse()); // the tap that started the app
    const taps = Notifications.addNotificationResponseReceivedListener(open);
    return () => taps.remove();
  }, [userId, router]);
}
