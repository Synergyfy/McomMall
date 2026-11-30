/** How an access pass grant was acquired. */
export enum AccessPassSource {
  PURCHASE = 'purchase',
  CODE = 'code',
  ADMIN = 'admin',
  CENTRAL = 'central',
}

/** Lifecycle status of a grant. */
export enum AccessPassGrantStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

/** Lifecycle status of a redemption code. */
export enum AccessPassCodeStatus {
  ACTIVE = 'active',
  EXHAUSTED = 'exhausted',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
}

/** Checkout lifecycle for a paid or free pass purchase. */
export enum AccessPassCheckoutStatus {
  PENDING = 'pending',
  PAID = 'paid',
  FAILED = 'failed',
  EXPIRED = 'expired',
}

/**
 * How a purchased pass should be delivered:
 * - immediate: grant now (on standby while a plan is active)
 * - after_plan: grant now, but expire `plan end + duration` so the full
 *   duration is available after the current plan
 * - code: issue a single-use code instead of granting now
 */
export enum AccessPassFulfilmentMode {
  IMMEDIATE = 'immediate',
  AFTER_PLAN = 'after_plan',
  CODE = 'code',
}

/** Payment rail used for an access-pass checkout. */
export enum AccessPassProvider {
  STRIPE = 'stripe',
  PAYPAL = 'paypal',
  MCOM_WALLET = 'mcom_wallet',
  FREE = 'free',
}

/** Immutable audit event written against a grant. */
export enum AccessPassGrantEventType {
  GRANTED = 'granted',
  EXTENDED = 'extended',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
}

/** Queue type for access-pass transactional email. */
export enum AccessPassEmailType {
  CODE_DELIVERY = 'code_delivery',
  REVOCATION_NOTICE = 'revocation_notice',
}

/** Durable outbox lifecycle. */
export enum AccessPassEmailStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  SENT = 'sent',
  FAILED = 'failed',
}

/** Upstream sync event lifecycle. */
export enum AccessPassSyncStatus {
  RECEIVED = 'received',
  PROCESSING = 'processing',
  APPLIED = 'applied',
  IGNORED = 'ignored',
  FAILED = 'failed',
}
