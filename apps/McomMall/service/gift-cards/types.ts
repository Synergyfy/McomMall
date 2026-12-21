export interface AssetCategory {
  id: string;
  name: string;
  ownerId: string;
  created_at: string;
  updated_at: string;
}

export interface GiftCardAsset {
  id: string;
  name: string;
  url: string;
  ownerId: string;
  created_at: string;
  updated_at: string;
  categories: AssetCategory[];
}

export interface GiftCardTemplate {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string | null;
  currency: string;
  minAmount?: number;
  maxAmount?: number;
  fixedAmounts?: number[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  media?: string[] | null;
}

export type PaymentProvider = "stripe" | "paypal" | "mcom_wallet";

export interface InitiatePurchaseDto {
  templateId: string;
  amount: number;
  recipientEmail: string;
  paymentProvider: PaymentProvider;
  recipientName?: string;
  senderName?: string;
  senderEmail?: string;
  personalMessage?: string;
  deliveryDate?: string;
  assetId?: string;
  htmlBody?: string;
  returnUrl?: string;
  cancelUrl?: string;
}

export interface VerifyPurchaseDto {
  paymentProvider: PaymentProvider;
  transactionId: string;
  purchaseDetails: InitiatePurchaseDto;
}
