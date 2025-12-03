export type ShipmentStatus = 'Pending' | 'Collected' | 'Warehouse' | 'In Transit' | 'Delivered' | 'Failed';

export interface Shipment {
  id: string;
  trackingNumber: string;
  status: ShipmentStatus;
  
  // Receiver
  destination: string;
  receiverName?: string;
  receiverPhone?: string | null;
  receiverEmail?: string | null;

  // Sender
  sender?: string; 
  pickupAddress?: string | null; 
  senderPhone?: string | null;
  senderEmail?: string | null;

  // Package Info
  type?: string; 
  packageType?: string | null;
  weight?: string | null; // Changed to string to match Prisma schema usually (or keep number if mapped)
  specialInstructions?: string | null; // <--- RENAMED from 'instructions'

  // Payment
  amount?: number | null;
  paymentStatus?: 'Paid' | 'Unpaid' | 'COD' | null;
  paymentMethod?: string | null;
  
  // Failure Reason
  failureReason?: string | null;

  // Date fields
  createdAt?: string;
  updatedAt?: string; 
  deliveredAt?: string; 
}