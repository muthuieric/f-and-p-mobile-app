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
  senderName?: string | null; 
  pickupAddress?: string | null; 
  senderPhone?: string | null;
  senderEmail?: string | null;

  // Package Info
  type?: string; 
  packageType?: string | null;
  weight?: string | null; 
  specialInstructions?: string | null; 

  // Payment (NEW FIELDS)
  amount?: number | null; 
  amountPaid?: string | null; 
  paymentStatus?: 'Pending' | 'Paid' | 'Failed' | 'COD' | null;
  paymentMethod?: string | null;
  mpesaReceipt?: string | null;
  mpesaPhoneNumber?: string | null;
  
  // Failure Reason
  failureReason?: string | null;

  // Date fields
  createdAt?: string;
  updatedAt?: string; 
  deliveredAt?: string; 
}