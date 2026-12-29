export type ShipmentStatus = "Pending" | "Collected" | "Warehouse" | "In Transit" | "Delivered" | "Failed";

export interface Shipment {
  id: string;
  trackingNumber: string;
  status: ShipmentStatus;

  destination: string;
  destLat: number | null;
  destLng: number | null;
  receiverName: string;
  receiverPhone: string | null;

  sender: string;
  senderName: string | null;
  senderPhone: string | null;
  pickupAddress: string | null;
  pickupLat: number | null;
  pickupLng: number | null;

  packageType: string | null;
  weight: string | null;
  specialInstructions: string | null;

  amountDue: string | number | null;
  paymentStatus: "Pending" | "Paid" | "Failed" | null;
  paymentMethod: "Prepaid" | "COD" | "Account" | "Deduct" | null;
  mpesaReceipt: string | null;

  /** Missing until the API with these fields is deployed, and in jobs saved by older versions */
  goodsAmount?: number | null;
  goodsReceipt?: string | null;
  goodsStatus?: "None" | "Pending" | "Paid" | "Failed";
  pickupFrom?: string | null;
  pickupTo?: string | null;
  deliverFrom?: string | null;
  deliverTo?: string | null;
  pinnedByReceiver?: boolean;
  returnOfId?: string | null;

  failureReason: string | null;
  podMethod: "signature" | "otp" | "photo" | null;
  receivedBy?: string | null;

  acceptedAt: string | null;
  arrivedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Earnings {
  enabled: boolean;
  rating: number | null;
  ratings: number;
  /** This week first. `week` is its Monday. */
  weeks: { week: string; jobs: number; amount: number }[];
}

export interface TaskPage {
  data: Shipment[];
  pageInfo: { total: number; limit: number; hasMore: boolean; nextCursor: string | null; prevCursor: string | null };
  driverId: string;
}
