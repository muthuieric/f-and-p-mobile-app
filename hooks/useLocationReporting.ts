import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { ApiError } from "@/lib/http";
import { createLocationQueue, type Fix } from "@/lib/locationQueue";
import { useShipmentApi } from "./useShipmentApi";

const HEARTBEAT_MS = 120_000;

const toFix = ({ coords, timestamp }: Location.LocationObject): Fix => ({
  latitude: coords.latitude,
  longitude: coords.longitude,
  // Phones report -1 when they don't know
  heading: coords.heading != null && coords.heading >= 0 && coords.heading <= 360 ? coords.heading : null,
  speed: coords.speed != null && coords.speed >= 0 ? coords.speed : null,
  accuracy: coords.accuracy,
  recordedAt: new Date(timestamp).toISOString(),
});

/**
 * Shares the rider's position while the app is open. Fixes taken without a
 * signal are kept on the phone and sent later. Returns false if location is off.
 */
export function useLocationReporting(userId: string | null) {
  const { sendLocations } = useShipmentApi();
  const [allowed, setAllowed] = useState(true);

  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let starting = false;
    let watch: Location.LocationSubscription | null = null;
    const key = `locations:${userId}`;
    const queue = createLocationQueue({
      send: sendLocations,
      load: () => AsyncStorage.getItem(key),
      save: (value) => (value ? AsyncStorage.setItem(key, value) : AsyncStorage.removeItem(key)),
      canRetry: (e) => !(e instanceof ApiError) || [0, 401, 408, 429].includes(e.status) || e.status >= 500,
    });

    const start = async () => {
      if (watch || starting) return;
      starting = true;
      try {
        const { granted } = await Location.requestForegroundPermissionsAsync();
        if (stopped) return;
        setAllowed(granted);
        if (!granted) return;
        const sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 10_000, distanceInterval: 10 },
          (location) => void queue.add(toFix(location)),
        );
        if (stopped) sub.remove();
        else watch = sub;
      } catch {
        if (!stopped) setAllowed(false); // location services are switched off
      } finally {
        starting = false;
      }
    };
    void start();

    // A parked rider sends no movement, so check in now and then to stay "live"
    const heartbeat = setInterval(() => {
      if (!watch || AppState.currentState !== "active") return;
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
        .then((location) => queue.add(toFix(location)))
        .catch(() => undefined);
      void queue.flush();
    }, HEARTBEAT_MS);
    // The rider may have just turned location on in the phone's settings
    const appState = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void start();
      void queue.flush();
    });

    return () => {
      stopped = true;
      watch?.remove();
      clearInterval(heartbeat);
      appState.remove();
    };
  }, [userId, sendLocations]);

  return allowed;
}
