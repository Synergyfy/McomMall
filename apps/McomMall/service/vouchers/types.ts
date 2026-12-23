export interface VoucherProduct {
  id: string;
  name: string;
  description?: string;
  fixedAmounts?: number[];
  allowCustomAmount?: boolean;
  minCustomAmount?: number;
  maxCustomAmount?: number;
  expiryDays?: number;
  usage?: 'both' | 'online_only' | 'instore_only';
  allowPartialRedemption?: boolean;
  isEnabled?: boolean;
  bonusThreshold?: number;
  bonusAmount?: number;
  allowReloading?: boolean;
  allowGifting?: boolean;
  allowSharing?: boolean;
  maxReloadAmount?: number | null;
  maxSharers?: number | null;
  backgroundImage?: string;
  textColor?: string;
  media?: string[] | null;
  user?: any;
  voucherType?: string;
  valueType?: string;
  value?: number;
  rules?: string;
  expiryDate?: string | null;
  distributionChannels?: string[];
  status?: string;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  adminDisabled?: boolean;
  reviewNote?: string | null;
  quotaLocked?: boolean;
}

export interface InitiateVoucherPurchaseDto {
  voucherProductId: string;
  amount: number;
  paymentProvider: 'stripe' | 'paypal' | 'mcom_wallet';
  recipientName?: string;
  recipientEmail?: string;
  personalMessage?: string;
  deliveryDate?: string;
  returnUrl?: string;
  cancelUrl?: string;
}


export interface RedeemVoucherDto {
  code: string;
  amount?: number;
}

export interface VoucherShare {
  id: string;
  voucherId?: string;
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

export interface IncomingVoucherShare {
  id: string;
  email: string;
  role: 'recipient' | 'shared';
  status: string;
  createdAt: string;
  voucher?: {
    id: string;
    balance: number;
    status: string;
    expiresAt?: string | null;
    voucherProduct?: {
      id: string;
      name: string;
      description?: string;
      backgroundImage?: string | null;
      textColor?: string | null;
    } | null;
    business?: {
      id: string;
      businessName: string;
    } | null;
  } | null;
}

export interface Voucher {
  id: string;
  code: string;
  initialValue: string;
  amount?: number; // Added to match page usage
  balance: string;
  status:
  | 'UNREDEEMED' | 'unredeemed'
  | 'PARTIALLY_REDEEMED' | 'partially_redeemed'
  | 'REDEEMED' | 'redeemed'
  | 'EXPIRED' | 'expired'
  | 'DISABLED' | 'disabled';
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  recipientEmail?: string;
  recipientName?: string;
  voucherProduct?: VoucherProduct;
  buyer?: any;
  owner?: any;
  business?: any;
  shares?: VoucherShare[];
  media?: string[] | null;
  user?: any;
  purchaseBusiness?: any;
  maskedCode?: string;
  codeMasked?: boolean;
  hasBalance?: boolean;
  deliveryDate?: string | null;
  deliveryStatus?: string;
  isGift?: boolean;
  sentToName?: string | null;
  sentToEmail?: string | null;
}

export interface VoucherCodeRevealResponse {
  code?: string;
  maskedCode: string;
  revealed: boolean;
  requiresOtp: boolean;
  emailHint?: string;
  expiresInSeconds?: number;
  message?: string;
}

export interface VoucherTransactionLog {
  id: string;
  type: 'purchase' | 'reload' | 'redemption' | 'reversal' | 'refund';
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  notes?: string | null;
  createdAt: string;
  orderId?: string | null;
  business?: { id: string; businessName: string } | null;
  spentBy?: { id: string; name: string; email: string } | null;
  processedBy?: { id: string; name: string; email: string } | null;
}

export interface CreateVoucherProductDto {
  id?: string;
  name: string;
  description?: string;
  fixedAmounts?: number[];
  allowCustomAmount?: boolean;
  minCustomAmount?: number;
  maxCustomAmount?: number;
  usage?: 'online_only' | 'instore_only' | 'both';
  isEnabled?: boolean;
  expiryDays?: number;
  allowPartialRedemption?: boolean;
  bonusThreshold?: number;
  bonusAmount?: number;
  allowReloading?: boolean;
  allowGifting?: boolean;
  allowSharing?: boolean;
  maxReloadAmount?: number;
  maxSharers?: number;
  backgroundImage?: any;
  textColor?: string;
  voucherType?: string;
  valueType?: string;
  value?: number;
  rules?: string;
  expiryDate?: string | null;
  distributionChannels?: string[];
  status?: string;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  adminDisabled?: boolean;
  reviewNote?: string | null;
  quotaLocked?: boolean;
}

export type UpdateVoucherProductDto = Partial<CreateVoucherProductDto>;

export interface VerifyVoucherPurchaseDto {
  paymentProvider: 'stripe' | 'paypal' | 'mcom_wallet';
  transactionId: string;
  purchaseDetails: InitiateVoucherPurchaseDto;
}

export interface StripeVoucherPurchaseResponse {
  provider: 'stripe';
  clientSecret: string;
}

export interface PayPalVoucherPurchaseResponse {
  provider: 'paypal';
  orderId: string;
}

export interface WalletVoucherPurchaseResponse {
  provider: 'mcom_wallet';
  transactionId: string;
}

export interface PurchaseVoucherDto {
  voucherProductId: string;
  amount: number;
  recipientEmail?: string;
}

export interface InitiateReloadDto {
  amount: number;
  paymentProvider: 'stripe' | 'paypal' | 'mcom_wallet';
  returnUrl?: string;
  cancelUrl?: string;
}

interface ReloadDetailsDto {
  amount: number;
}

export interface VerifyReloadDto {
  reloadDetails: ReloadDetailsDto;
  paymentProvider: 'stripe' | 'paypal' | 'mcom_wallet';
  transactionId: string;
}
/** Balance of a voucher the signed-in user is entitled to (checkout). */
export interface VoucherBalance {
  code: string;
  status: string;
  balance: number;
  currency: string;
  initialValue: number;
  expiresAt: string | null;
  allowPartialRedemption: boolean;
}

export type VoucherCheckoutBalanceResponse =
  import('@/service/instruments/types').CheckoutInstrumentBalanceResult<VoucherBalance>;
