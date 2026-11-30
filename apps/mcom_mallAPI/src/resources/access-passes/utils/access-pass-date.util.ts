/**
 * UTC date helpers for access-pass calculations.
 *
 * All expiry arithmetic is done on UTC calendar days so a DST transition never
 * shifts the expiry instant.
 */
export function addDaysUtc(start: Date, days: number): Date {
  const result = new Date(start);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function maxDate(a: Date, b: Date): Date {
  return a.getTime() >= b.getTime() ? a : b;
}

export function daysRemaining(expiresAt: Date, now = new Date()): number {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (ms <= 0) return 0;
  return Math.ceil(ms / 86_400_000);
}
