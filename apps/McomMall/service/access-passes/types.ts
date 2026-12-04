export interface AccessPassQuotas {
  allowProductListing: boolean;
  allowServiceListing: boolean;
  allowCouponCreation: boolean;
  allowVoucherCreation: boolean;
  allowGiftCardCreation: boolean;
  allowLoyaltyPrograms: boolean;
  allowPromotionalProductImports: boolean;
  allowPromotionalServiceImports: boolean;
  maxProducts: number;
  maxServices: number;
  maxGiftCardTemplates: number;
  maxCouponTemplates: number;
  maxVoucherTemplates: number;
  maxLoyaltyPrograms: number;
  maxPromotionalProductImports: number;
  maxPromotionalServiceImports: number;
  maxImagesPerListing: number;
  featuredListingAllowance: number;
}

export interface AccessPassFeatureFlags {
  priorityInSearch: boolean;
  advancedAnalytics: boolean;
  dedicatedSupport: boolean;
  allowCustomBranding: boolean;
  allowGroupCreation: boolean;
}

export interface AccessPassConfiguration {
  quotas: AccessPassQuotas;
  featureFlags: AccessPassFeatureFlags;
  disabledNavIds?: string[];
}

export interface AccessPassPlan {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  currency: string;
  durationDays: number;
  features: string[] | null;
  configuration: AccessPassConfiguration;
  isActive: boolean;
  purchaseEnabled: boolean;
  codeRedemptionEnabled: boolean;
  visibility: 'public' | 'hidden';
  isSnapshot: boolean;
  externalPlanId: string | null;
}

export interface AccessPassView {
  id: string;
  planId: string | null;
  planName: string;
  source: 'purchase' | 'code' | 'admin' | 'central';
  status: 'active' | 'expired' | 'revoked';
  startsAt: string;
  expiresAt: string;
  activationAfter?: string | null;
  daysRemaining: number;
  features: string[];
  configuration: AccessPassConfiguration;
  disabledNavIds: string[];
  price: number;
  currency: string;
  codeId: string | null;
  transactionId: string | null;
  externalPlanId?: string | null;
  centralPackageId?: string | null;
}

export interface AccessPassMe {
  hasAccess: boolean;
  source: 'none' | 'access_pass';
  pass: AccessPassView | null;
  passes: AccessPassView[];
}

export type AccessPassProvider = 'stripe' | 'paypal' | 'mcom_wallet';

export type AccessPassFulfilmentMode = 'immediate' | 'after_plan' | 'code';

export interface AccessPassCodeItem {
  id: string;
  code: string;
  planId: string;
  planName: string | null;
  durationDays: number | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface InitiatePurchaseInput {
  planId: string;
  provider: AccessPassProvider;
  fulfilmentMode?: AccessPassFulfilmentMode;
  idempotencyKey?: string;
  returnUrl?: string;
  cancelUrl?: string;
}

export interface InitiatePurchaseResult {
  status: 'pending' | 'granted' | 'code_issued';
  checkout: {
    id: string;
    status: string;
    provider: string;
    amount: number;
    currency: string;
    idempotencyKey: string;
    fulfilmentMode?: AccessPassFulfilmentMode;
  };
  fulfilmentMode?: AccessPassFulfilmentMode;
  provider?: string;
  clientSecret?: string;
  providerRef?: string | null;
  chargeId?: string | null;
  orderId?: string;
  approvalUrl?: string | null;
  holdId?: string;
  expiresAt?: string;
  grant?: AccessPassView | null;
  code?: AccessPassCodeItem | null;
}

export type ConfirmPurchaseResult =
  | { status: 'granted'; checkout: InitiatePurchaseResult['checkout']; grant: unknown }
  | { status: 'code_issued'; checkout: InitiatePurchaseResult['checkout']; code: AccessPassCodeItem };

export interface ConfirmPurchaseInput {
  checkoutId: string;
  providerRef?: string;
  holdId?: string;
}

export interface RedeemCodeResult {
  pass: AccessPassView;
  extended: boolean;
  code: { id: string; code: string; remainingUses: number };
}

export function formatAccessPassPrice(plan: AccessPassPlan): string {
  const amount = Number(plan.price);
  if (!Number.isFinite(amount) || amount <= 0) return 'Free';
  try {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: plan.currency || 'GBP',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${plan.currency || 'GBP'} ${amount.toFixed(2)}`;
  }
}

export function formatQuotaValue(value: number, allowed = true): string {
  if (!allowed) return 'Not included';
  if (value === -1) return 'Unlimited';
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  return String(value);
}

export function formatAccessPassDate(value: string | Date | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Human summary of what a plan grants, without exposing the raw schema. */
export function getPlanHighlights(plan: AccessPassPlan) {
  const quotas = plan.configuration?.quotas;
  const flags = plan.configuration?.featureFlags;
  if (!quotas || !flags) return [];

  const highlights: string[] = [];
  if (quotas.allowProductListing) {
    highlights.push(
      `${formatQuotaValue(quotas.maxProducts)} product listing${quotas.maxProducts === 1 ? '' : 's'}`,
    );
  }
  if (quotas.allowServiceListing) {
    highlights.push(
      `${formatQuotaValue(quotas.maxServices)} service listing${quotas.maxServices === 1 ? '' : 's'}`,
    );
  }
  if (quotas.maxGiftCardTemplates > 0 || quotas.maxGiftCardTemplates === -1) {
    highlights.push(
      `${formatQuotaValue(quotas.maxGiftCardTemplates)} gift card template${quotas.maxGiftCardTemplates === 1 ? '' : 's'}`,
    );
  }
  if (quotas.maxCouponTemplates > 0 || quotas.maxCouponTemplates === -1) {
    highlights.push(
      `${formatQuotaValue(quotas.maxCouponTemplates)} coupon template${quotas.maxCouponTemplates === 1 ? '' : 's'}`,
    );
  }
  if (quotas.maxVoucherTemplates > 0 || quotas.maxVoucherTemplates === -1) {
    highlights.push(
      `${formatQuotaValue(quotas.maxVoucherTemplates)} voucher template${quotas.maxVoucherTemplates === 1 ? '' : 's'}`,
    );
  }
  if (
    quotas.maxPromotionalProductImports > 0 ||
    quotas.maxPromotionalProductImports === -1
  ) {
    highlights.push(
      `${formatQuotaValue(quotas.maxPromotionalProductImports)} promotional product import${quotas.maxPromotionalProductImports === 1 ? '' : 's'}`,
    );
  }
  if (
    quotas.maxPromotionalServiceImports > 0 ||
    quotas.maxPromotionalServiceImports === -1
  ) {
    highlights.push(
      `${formatQuotaValue(quotas.maxPromotionalServiceImports)} promotional service import${quotas.maxPromotionalServiceImports === 1 ? '' : 's'}`,
    );
  }
  if (flags.advancedAnalytics) highlights.push('Advanced analytics');
  if (flags.priorityInSearch) highlights.push('Priority in search');
  if (flags.allowCustomBranding) highlights.push('Custom branding');
  if (flags.allowGroupCreation) highlights.push('Group creation');
  if (flags.dedicatedSupport) highlights.push('Dedicated support');
  return highlights;
}

export function getPassQuotaRows(pass: AccessPassView) {
  const quotas = pass.configuration?.quotas;
  if (!quotas) return [];
  return [
    {
      label: 'Products',
      value: quotas.allowProductListing
        ? formatQuotaValue(quotas.maxProducts)
        : 'Not included',
    },
    {
      label: 'Services',
      value: quotas.allowServiceListing
        ? formatQuotaValue(quotas.maxServices)
        : 'Not included',
    },
    {
      label: 'Images / listing',
      value: formatQuotaValue(quotas.maxImagesPerListing),
    },
    {
      label: 'Gift card templates',
      value: quotas.allowGiftCardCreation
        ? formatQuotaValue(quotas.maxGiftCardTemplates)
        : 'Not included',
    },
    {
      label: 'Coupons',
      value: quotas.allowCouponCreation
        ? formatQuotaValue(quotas.maxCouponTemplates)
        : 'Not included',
    },
    {
      label: 'Vouchers',
      value: quotas.allowVoucherCreation
        ? formatQuotaValue(quotas.maxVoucherTemplates)
        : 'Not included',
    },
    {
      label: 'Loyalty programs',
      value: quotas.allowLoyaltyPrograms
        ? formatQuotaValue(quotas.maxLoyaltyPrograms)
        : 'Not included',
    },
    {
      label: 'Promotional product imports',
      value: quotas.allowPromotionalProductImports
        ? formatQuotaValue(quotas.maxPromotionalProductImports)
        : 'Not included',
    },
    {
      label: 'Promotional service imports',
      value: quotas.allowPromotionalServiceImports
        ? formatQuotaValue(quotas.maxPromotionalServiceImports)
        : 'Not included',
    },
    {
      label: 'Featured listings',
      value: formatQuotaValue(quotas.featuredListingAllowance),
    },
  ];
}

export function getPassProgress(pass: AccessPassView): number {
  const start = new Date(pass.startsAt).getTime();
  const end = new Date(pass.expiresAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 0;
  }
  const remaining = Math.max(0, end - Date.now());
  return Math.min(100, Math.max(0, Math.round((remaining / (end - start)) * 100)));
}
