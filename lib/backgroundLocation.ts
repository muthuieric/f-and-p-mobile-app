import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

const TASK = "rider-location";

let sink: ((location: Location.LocationObject) => void) | null = null;
// Starting and stopping take a moment, so they run one after the other
let turn: Promise<unknown> = Promise.resolve();

const stopUpdates = async () => {
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(TASK).catch(() => undefined);
};

// Must be defined when the app loads, not inside a component
if (Platform.OS !== "web") {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data }) => {
    if (sink) data?.locations?.forEach(sink);
    else await stopUpdates(); // nobody is listening any more, so stop using the battery
  });
}

/**
 * Keeps sending positions with the phone locked. Because the rider starts it
 * with the app open, "allow while using the app" is enough on both systems.
 * Returns false where it can't run, e.g. in Expo Go.
 */
export function startBackground(onFix: (location: Location.LocationObject) => void): Promise<boolean> {
  sink = onFix;
  const started = turn.then(async () => {
    if (Platform.OS === "web" || sink !== onFix) return false;
    try {
      await Location.startLocationUpdatesAsync(TASK, {
        accuracy: Location.Accuracy.High,
        timeInterval: 15_000,
        distanceInterval: 20,
        activityType: Location.ActivityType.AutomotiveNavigation,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: "Sharing your location",
          notificationBody: "Dispatch and the customer can follow you until your jobs are finished.",
          notificationColor: "#ff5a1f",
          killServiceOnDestroy: true,
        },
      });
      return true;
    } catch {
      return false;
    }
  });
  turn = started;
  return started;
}

export function stopBackground(onFix: (location: Location.LocationObject) => void) {
  if (sink === onFix) sink = null;
  turn = turn.then(() => (sink || Platform.OS === "web" ? undefined : stopUpdates()));
}
