/**
 * Short-lived cache for subscription decisions.
 *
 * Kept in its own module (rather than on the guard) so the membership service
 * can invalidate it after a purchase/trial without importing the guard, which
 * would create a circular dependency.
 */
export class SubscriptionAccessCache {
  private static readonly cache = new Map<
    string,
    { result: boolean; timestamp: number; expiresAt?: number }
  >();

  private static readonly TTL_MS = 5 * 60 * 1000;

  static get(key: string): boolean | null {
    const cached = SubscriptionAccessCache.cache.get(key);
    const now = Date.now();
    if (
      !cached ||
      now - cached.timestamp >= SubscriptionAccessCache.TTL_MS ||
      (cached.expiresAt !== undefined && now >= cached.expiresAt)
    ) {
      if (cached) {
        SubscriptionAccessCache.cache.delete(key);
      }
      return null;
    }
    return cached.result;
  }

  /**
   * `expiresAt` caps the cached `true` decision at the entitlement's own
   * expiry so a pass cannot remain cached past the instant it stops granting
   * access.
   */
  static set(key: string, result: boolean, expiresAt?: Date | null): void {
    SubscriptionAccessCache.cache.set(key, {
      result,
      timestamp: Date.now(),
      expiresAt: expiresAt ? new Date(expiresAt).getTime() : undefined,
    });
  }

  static clear(key?: string): void {
    if (key) {
      SubscriptionAccessCache.cache.delete(key);
    } else {
      SubscriptionAccessCache.cache.clear();
    }
  }
}
