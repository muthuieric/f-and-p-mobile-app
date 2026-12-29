import type { Shipment, ShipmentStatus } from "@/types";

export type NextStep =
  | { kind: "accept"; label: string }
  | { kind: "scan"; label: string; hint: string; to: "Collected" | "Warehouse" | "In Transit" }
  | { kind: "proof"; label: string; hint: string };

/** The one thing the rider should do next, or null when the job is finished. */
export function nextStep(s: Pick<Shipment, "status" | "acceptedAt">): NextStep | null {
  switch (s.status) {
    case "Pending":
      return s.acceptedAt ? { kind: "scan", label: "Scan to collect", hint: "Scan the label to collect", to: "Collected" } : { kind: "accept", label: "Accept job" };
    case "Collected":
      return { kind: "scan", label: "Scan into warehouse", hint: "Scan the label at the warehouse", to: "Warehouse" };
    case "Warehouse":
      return { kind: "scan", label: "Scan to start delivery", hint: "Scan the label to start delivery", to: "In Transit" };
    case "In Transit":
      // Not Delivered yet: that happens only once proof is captured
      return { kind: "proof", label: "Scan to hand over", hint: "Scan the label to hand over" };
    default:
      return null;
  }
}

export const JOB_STEPS = ["Accept", "Collect", "Warehouse", "Set off", "Deliver"];

/** How many of JOB_STEPS are finished. The next one is what `nextStep` asks for. */
export function stepsDone(s: Pick<Shipment, "status" | "acceptedAt">) {
  if (s.status === "Pending") return s.acceptedAt ? 1 : 0;
  return { Collected: 2, Warehouse: 3, "In Transit": 4, Delivered: 5, Failed: 0 }[s.status];
}

/** Cash-on-delivery jobs that nobody has paid for yet. */
export const mustCollect = (s: Pick<Shipment, "paymentMethod" | "paymentStatus" | "status">) => s.paymentMethod === "COD" && s.paymentStatus !== "Paid" && s.status !== "Failed";

export const isDone = (status: ShipmentStatus) => status === "Delivered" || status === "Failed";

/** Labels may hold the tracking number alone, or a tracking link that contains it. */
export function scanMatches(data: string, trackingNumber: string) {
  const scanned = data.trim().toUpperCase();
  return scanned === trackingNumber.toUpperCase() || scanned.split(/[^A-Z0-9]+/).includes(trackingNumber.toUpperCase());
}

/** Opens the exact point if it is known, otherwise searches for the address. */
export function navigationUrl(address: string, lat?: number | null, lng?: number | null) {
  const destination = lat != null && lng != null ? `${lat},${lng}` : address;
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(destination)}`;
}
