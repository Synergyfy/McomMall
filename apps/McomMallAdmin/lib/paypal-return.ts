export type AdminPayPalPurpose = 'checkout' | 'membership';

export interface PendingAdminPayPalPurchase {
  purpose: AdminPayPalPurpose;
  details: Record<string, unknown>;
  createdAt: number;
}

const PENDING_KEY = 'mcom_admin_paypal_pending_purchase';

export function buildPayPalReturnUrls() {
  if (typeof window === 'undefined') {
    return { returnUrl: undefined, cancelUrl: undefined };
  }
  const base = `${window.location.origin}/payment/paypal/return`;
  const returnTo = `${window.location.pathname}${window.location.search}`;
  return {
    returnUrl: `${base}?returnTo=${encodeURIComponent(returnTo)}`,
    cancelUrl: `${base}?cancel=1&returnTo=${encodeURIComponent(returnTo)}`,
  };
}

export function storePendingPayPalPurchase(
  purpose: AdminPayPalPurpose,
  details: Record<string, unknown>,
) {
  if (typeof window === 'undefined') return;
  const pending: PendingAdminPayPalPurchase = {
    purpose,
    details,
    createdAt: Date.now(),
  };
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
}

export function readPendingPayPalPurchase(): PendingAdminPayPalPurchase | null {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem(PENDING_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PendingAdminPayPalPurchase;
    if (!parsed?.purpose || !parsed?.details) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingPayPalPurchase() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(PENDING_KEY);
}
