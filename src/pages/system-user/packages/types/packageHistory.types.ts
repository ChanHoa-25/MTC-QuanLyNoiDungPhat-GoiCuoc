export type PaymentStatus =
  | "success"
  | "cancelled"
  | "processing"
  | "pending"
  | "unknown";

export interface PackageHistoryItem {
  id: string;
  identifier: string;
  organizationId: string;
  organization: string;
  renewedAt: string;
  capacity: string;
  duration: string;
  effectivePeriod: string;
  price: number;
  payer: string;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
}
