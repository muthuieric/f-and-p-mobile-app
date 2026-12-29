import type { Shipment } from "@/types";

type Money = Pick<Shipment, "paymentMethod" | "paymentStatus" | "amountDue" | "status"> & Partial<Pick<Shipment, "goodsAmount" | "goodsStatus">>;

export interface Due {
  /** The delivery price, if the receiver or sender still has to pay it. Null if dispatch hasn't set it. */
  fee: number | null;
  /** Money for the shop. The package may not be handed over without it. */
  goods: number;
  total: number;
  anything: boolean;
}

/** What the rider can still ask for on this job. The API works out the real amount the same way. */
export function due(s: Money): Due {
  const goods = s.goodsAmount && s.goodsStatus !== "Paid" ? s.goodsAmount : 0;
  const owesFee = s.paymentStatus !== "Paid" && s.paymentMethod !== "Account" && s.paymentMethod !== "Deduct";
  const fee = !owesFee ? 0 : s.amountDue == null ? null : Number(s.amountDue);
  return { fee, goods, total: goods + (fee ?? 0), anything: goods > 0 || owesFee };
}

/** Money to collect at the door: always the shop's, and the price on cash-on-delivery jobs. */
export function mustCollect(s: Money): number | null {
  if (s.status === "Failed") return null;
  const { fee, goods } = due(s);
  const atDoor = goods + (s.paymentMethod === "COD" ? fee ?? 0 : 0);
  return atDoor > 0 || (s.paymentMethod === "COD" && fee === null) ? atDoor : null;
}

export const kes = (n: number) => `KES ${n.toLocaleString()}`;
