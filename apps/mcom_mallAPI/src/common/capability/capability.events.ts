/**
 * Emitted whenever a user's effective entitlement may have changed: plan
 * purchase, trial start, admin grant, access-pass grant/revoke/expiry, or
 * membership expiry. The capability module listens and recomputes quota locks.
 */
export const CAPABILITY_ENTITLEMENT_CHANGED = 'capability.entitlement.changed';
export const CAPABILITY_PLAN_VARIANT_CHANGED = 'capability.plan.variant.changed';

export interface CapabilityEntitlementChangedEvent {
  userId: string;
  reason?: string;
}

export interface CapabilityPlanVariantChangedEvent {
  variantId: string;
}
