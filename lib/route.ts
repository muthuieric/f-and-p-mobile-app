import type { Shipment } from "@/types";
import { isDone } from "./flow.ts";
import { distanceM } from "./locationQueue.ts";

interface Point {
  latitude: number;
  longitude: number;
}
type Stop = Pick<Shipment, "status" | "pickupLat" | "pickupLng" | "destLat" | "destLng">;

/** Where the rider has to go next for this job, if it is pinned on the map. */
export function nextPoint(s: Stop): Point | null {
  if (isDone(s.status)) return null;
  const [latitude, longitude] = s.status === "Pending" ? [s.pickupLat, s.pickupLng] : [s.destLat, s.destLng];
  return latitude != null && longitude != null ? { latitude, longitude } : null;
}

/**
 * Orders jobs so that each stop is the closest one to the stop before it, in a
 * straight line. Jobs that aren't on the map keep their order at the end.
 */
export function nearestFirst<T extends Stop>(jobs: T[], from: Point): T[] {
  const left = jobs.flatMap((job) => {
    const at = nextPoint(job);
    return at ? [{ job, at }] : [];
  });
  const ordered: T[] = [];
  let here = from;
  while (left.length) {
    const distances = left.map((x) => distanceM(here, x.at));
    const [next] = left.splice(distances.indexOf(Math.min(...distances)), 1);
    ordered.push(next.job);
    here = next.at;
  }
  return [...ordered, ...jobs.filter((job) => !nextPoint(job))];
}
