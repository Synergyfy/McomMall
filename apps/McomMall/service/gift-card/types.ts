export interface GiftCardTemplate {
  id: string; // UUID
  name: string;
  description?: string;
  backgroundImageUrl?: string | null;
  imageUrl?: string | null; // Added to match previous usage
  backgroundColor?: string;
  textColor?: string;
  fixedAmounts?: number[];
  allowCustomAmount: boolean;
  minCustomAmount?: number;
  maxCustomAmount?: number;
  expiryPeriodDays?: number;
  isActive: boolean;
  ownerId: string; // User UUID
  allowReloading?: boolean;
  allowGifting?: boolean;
  allowSharing?: boolean;
  maxReloadAmount?: number | null;
  maxSharers?: number | null;
  bonusThreshold?: number;
  bonusAmount?: number;
  media?: string[] | null;
  logoUrl?: string | null;
  businessName?: string | null;
  spendingLocations?: { id: string; label: string; type: string }[] | null;
  previewSvg?: string | null;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  adminDisabled?: boolean;
  reviewNote?: string | null;
  quotaLocked?: boolean;
}

export interface CreateGiftCardTemplateDto {
  name: string;
  description?: string;
  backgroundImageUrl?: string;
  backgroundColor?: string;
  textColor?: string;
  fixedAmounts?: number[];
  allowCustomAmount: boolean;
  minCustomAmount?: number;
  maxCustomAmount?: number;
  expiryPeriodDays?: number;
  allowReloading?: boolean;
  allowGifting?: boolean;
  allowSharing?: boolean;
  maxReloadAmount?: number;
  maxSharers?: number;
  bonusThreshold?: number;
  bonusAmount?: number;
  logoUrl?: string;
  spendingLocations?: { id: string; label: string; type: string }[];
  previewSvg?: string;
}

export interface InitiatePurchaseDto {
  templateId: string;
  amount: number;
  recipientEmail: string;
  recipientName: string;
  senderName: string;
  senderEmail?: string;
  personalMessage?: string;
  deliveryDate?: string;
  paymentProvider: 'stripe' | 'paypal' | 'mcom_wallet';
  returnUrl?: string;
  cancelUrl?: string;
}

export interface GiftCardShare {
  id: string;
  giftCardId?: string;
  email: string;
  userId?: string | null;
  role: 'recipient' | 'shared';
  status: 'pending' | 'accepted' | 'declined' | 'revoked';
  invitedById?: string | null;
  acceptedAt?: string | null;
  createdAt?: string;
  user?: {
    id?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
  } | null;
}

export interface IncomingGiftCardShare {
  id: string;
  email: string;
  role: 'recipient' | 'shared';
  status: string;
  createdAt: string;
  giftCard?: {
    id: string;
    currentBalance: number;
    currency: string;
    expiryDate?: string | null;
    template?: {
      id: string;
      name: string;
      description?: string;
      backgroundImageUrl?: string | null;
      backgroundColor?: string;
      textColor?: string;
    } | null;
    purchaseBusiness?: {
      id: string;
      businessName: string;
    } | null;
  } | null;
}

export interface MyPurchase {
  id: string;
  code: string;
  initialBalance: number;
  currentBalance: number;
  currency: string;
  recipientEmail: string;
  recipientName: string;
  senderName: string;
  personalMessage?: string;
  expiryDate?: string | null;
  purchaseBusiness?: {
    id: string;
    businessName: string;
    legalName: string;
    businessEmail: string;
    businessPhone: string;
    user: {
      firstName: string;
      lastName: string;
      email: string;
    };
  };
  createdAt: string;
  isReloadable?: boolean;
  maskedCode?: string;
  codeMasked?: boolean;
  hasBalance?: boolean;
  isGift?: boolean;
  sentToName?: string | null;
  sentToEmail?: string | null;
  deliveryStatus?: string;
  deliveryDate?: string;
  shares?: GiftCardShare[];
  template?: {
    id: string;
    name: string;
    description?: string;
    backgroundImageUrl?: string;
    backgroundColor?: string;
    textColor?: string;
    allowReloading?: boolean;
    allowGifting?: boolean;
    allowSharing?: boolean;
    maxReloadAmount?: number | null;
    maxSharers?: number | null;
    logoUrl?: string | null;
  };
}

export interface VerifyPurchaseDto {
  paymentProvider: 'stripe' | 'paypal' | 'mcom_wallet';
  transactionId: string;
  purchaseDetails: InitiatePurchaseDto;
}

export interface InitiatePurchaseResponse {
  provider: 'stripe' | 'paypal' | 'mcom_wallet';
  clientSecret?: string;
  orderId?: string;
  transactionId?: string;
}

export interface GiftCard {
  id: string;
  code: string;
  initialBalance: number;
  currentBalance: number;
  currency: string;
  recipientEmail: string | null;
  recipientName?: string | null;
  senderName?: string | null;
  personalMessage?: string | null;
  deliveryStatus: string;
  deliveryDate?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  allowReloading?: boolean;
  maskedCode?: string;
  codeMasked?: boolean;
  hasBalance?: boolean;
  isGift?: boolean;
  sentToName?: string | null;
  sentToEmail?: string | null;
  shares?: GiftCardShare[];
  template?: GiftCardTemplate;
  purchaseBusiness?: {
    id: string;
    businessName: string;
    legalName: string;
    businessEmail: string;
    businessPhone: string;
  };
}


export interface GiftCardBalanceResponse {
  initialBalance: string;
  currentBalance: string;
  currency: string;
  expiryDate: string;
}

export type GiftCardCheckoutBalanceResponse =
  import('@/service/instruments/types').CheckoutInstrumentBalanceResult<GiftCardBalanceResponse>;

export interface InitiateReloadDto {
  amount: number;
  paymentProvider: 'stripe' | 'paypal' | 'mcom_wallet';
  returnUrl?: string;
  cancelUrl?: string;
}

export interface InitiateReloadResponse {
  provider: 'stripe' | 'paypal' | 'mcom_wallet';
  clientSecret?: string;
  orderId?: string;
  approvalUrl?: string | null;
  transactionId?: string;
}

export interface VerifyReloadDto {
  paymentProvider: 'stripe' | 'paypal' | 'mcom_wallet';
  transactionId: string;
  reloadDetails: {
    amount: number;
  };
}

export interface GiftCardStatsDto {
  totalSold: number;
  totalRedeemed: number;
  outstandingLiability: number;
  activeCards: number;
}

export interface GiftCardChartDataDto {
  data: {
    month: string;
    sales: number;
    redemptions: number;
  }[];
}

export interface BulkCreateGiftCardDto {
  templateId: string;
  amount: number;
  quantity: number;
}

export interface ImportGiftCardDto {
  amount: number;
  recipientEmail?: string;
  recipientName?: string;
  senderName?: string;
  personalMessage?: string;
}

export interface ImportGiftCardsDto {
  giftCards: ImportGiftCardDto[];
}

export interface ImportGiftCardResponse {
  successCount: number;
  errorCount: number;
  errors: string[];
}

export interface Summary {
  totalGiftCards: number;
  totalLiability: number;
}

export interface SummaryStatisticsDto {
  summary: Summary;
  chartData: GiftCardChartDataDto;
}

export interface Transaction {
  id: string;
  type: 'PURCHASE' | 'REDEEM' | 'RELOAD' | 'ADJUSTMENT';
  amount: number;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  giftCardCode: string;
}

export interface AdjustBalanceDto {
  amount: number;
  notes?: string;
}

export interface CodeRevealResponse {
  code?: string;
  maskedCode: string;
  revealed: boolean;
  requiresOtp: boolean;
  emailHint?: string;
  expiresInSeconds?: number;
  message?: string;
}

export interface GiftCardTransactionLog {
  id: string;
  type: 'PURCHASE' | 'REDEEM' | 'REFUND' | 'RELOAD' | 'ADJUSTMENT' | 'EXPIRY';
  amount: number;
  notes?: string | null;
  createdAt: string;
  orderId?: string | null;
  business?: { id: string; businessName: string } | null;
  spentBy?: { id: string; name: string; email: string } | null;
  processedBy?: { id: string; name: string; email: string } | null;
}