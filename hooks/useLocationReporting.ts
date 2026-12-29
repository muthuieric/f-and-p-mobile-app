import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { startBackground, stopBackground } from "@/lib/backgroundLocation";
import { getDuty, setDuty, subscribeDuty } from "@/lib/duty";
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

/** In a browser, Expo's location package throws here, which would take the whole app down. */
const end = (watch: Location.LocationSubscription) => {
  try {
    watch.remove();
  } catch {
    // Nothing left to stop
  }
};

/**
 * Shares the rider's position while the app is open and, during an accepted job,
 * with the phone locked too. Fixes taken without a signal are kept on the phone
 * and sent later. Returns false if location is off.
 */
export function useLocationReporting(userId: string | null) {
  const { sendLocations } = useShipmentApi();
  const onDuty = useSyncExternalStore(subscribeDuty, getDuty, getDuty);
  const [allowed, setAllowed] = useState(true);
  const queueRef = useRef<ReturnType<typeof createLocationQueue> | null>(null);

  useEffect(() => {
    if (!userId) return;
    const key = `locations:${userId}`;
    queueRef.current = createLocationQueue({
      send: sendLocations,
      load: () => AsyncStorage.getItem(key),
      save: (value) => (value ? AsyncStorage.setItem(key, value) : AsyncStorage.removeItem(key)),
      canRetry: (e) => !(e instanceof ApiError) || [0, 401, 408, 429].includes(e.status) || e.status >= 500,
    });
    return () => {
      queueRef.current = null;
      setDuty(false); // the next rider's jobs decide again
    };
  }, [userId, sendLocations]);

  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let starting = false;
    let running = false;
    let watch: Location.LocationSubscription | null = null;
    const onFix = (location: Location.LocationObject) => void queueRef.current?.add(toFix(location));

    const start = async () => {
      if (running || starting) return;
      starting = true;
      try {
        const { granted } = await Location.requestForegroundPermissionsAsync();
        if (stopped) return;
        setAllowed(granted);
        if (!granted) return;
        if (onDuty && (await startBackground(onFix))) {
          running = !stopped;
          return;
        }
        if (stopped) return;
        const sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 10_000, distanceInterval: 10 }, onFix);
        if (stopped) end(sub);
        else {
          watch = sub;
          running = true;
        }
      } catch {
        if (!stopped) setAllowed(false); // location services are switched off
      } finally {
        starting = false;
      }
    };
    void start();

    // A parked rider sends no movement, so check in now and then to stay "live"
    const heartbeat = setInterval(() => {
      if (!running || (AppState.currentState !== "active" && !onDuty)) return;
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).then(onFix).catch(() => undefined);
      void queueRef.current?.flush();
    }, HEARTBEAT_MS);
    // The rider may have just turned location on in the phone's settings
    const appState = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void start();
      void queueRef.current?.flush();
    });

    return () => {
      stopped = true;
      if (watch) end(watch);
      if (onDuty) stopBackground(onFix);
      clearInterval(heartbeat);
      appState.remove();
    };
  }, [userId, onDuty]);

  return allowed;
}
