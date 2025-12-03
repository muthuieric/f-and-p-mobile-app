// Added 'Failed' to the list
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
  senderAddress?: string | null; 
  senderPhone?: string | null;
  senderEmail?: string | null;

  // Package Info
  type?: string; 
  packageType?: string | null;
  weight?: number | null;
  instructions?: string | null;

  // Payment
  amount?: number | null;
  paymentStatus?: 'Paid' | 'Unpaid' | 'COD' | null;
  paymentMethod?: string | null;
  
  // Date fields
  createdAt?: string;
  updatedAt?: string; 
  deliveredAt?: string; 
}