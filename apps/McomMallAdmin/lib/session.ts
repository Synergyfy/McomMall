/**
 * Session timing rules shared by the browser and the edge proxy.
 *
 * Keep this module free of browser-only imports (no js-cookie, no React) so
 * that `proxy.ts` can use it in the edge runtime.
 *
 * The backend issues 30 minute access tokens and 7 day refresh tokens. The
 * admin session is kept alive only while the admin is actively working:
 * activity refreshes the access token shortly before it expires, and an idle
 * admin is logged out instead of being silently revived.
 */

export const ACCESS_TOKEN_LIFETIME_MS = 30 * 60 * 1000; // matches backend default
export const IDLE_TIMEOUT_MS = ACCESS_TOKEN_LIFETIME_MS;
export const REFRESH_AHEAD_MS = 5 * 60 * 1000;
export const ACTIVITY_THROTTLE_MS = 30 * 1000;
export const SESSION_CHECK_INTERVAL_MS = 60 * 1000;

export const LAST_ACTIVITY_COOKIE = 'mcom_mall_last_activity';

export interface JwtPayload {
  exp?: number;
  iat?: number;
  [key: string]: unknown;
}

/** Decode a JWT payload without verifying the signature. */
export function decodeJwt(token?: string | null): JwtPayload | null {
  if (!token) return null;

  const parts = token.split('.');
  if (parts.length < 2) return null;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      '='
    );
    return JSON.parse(atob(padded)) as JwtPayload;
  } catch {
    return null;
  }
}

/** Expiry timestamp (ms since epoch) for a JWT, or null when unknown. */
export function getTokenExpiryMs(token?: string | null): number | null {
  const exp = decodeJwt(token)?.exp;
  return typeof exp === 'number' ? exp * 1000 : null;
}

/**
 * Whether a JWT has expired. Tokens we cannot decode are treated as valid so
 * the API's 401 handler remains the source of truth for opaque token formats.
 */
export function isTokenExpired(
  token?: string | null,
  clockSkewMs = 0
): boolean {
  const expiry = getTokenExpiryMs(token);
  if (expiry === null) return false;
  return Date.now() + clockSkewMs >= expiry;
}

/** Milliseconds until a JWT expires, or null when the expiry is unknown. */
export function getTokenRemainingMs(token?: string | null): number | null {
  const expiry = getTokenExpiryMs(token);
  if (expiry === null) return null;
  return expiry - Date.now();
}

/** Routes that require an authenticated admin session. */
export function isProtectedPath(pathname: string): boolean {
  return (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/')
  );
}

/**
 * Whether the admin has been away for longer than the idle window.
 * A missing timestamp (e.g. a session created before this feature) is treated
 * as active; the token's own expiry still applies.
 */
export function isSessionIdle(
  lastActivityMs: number | null | undefined,
  now = Date.now()
): boolean {
  if (!lastActivityMs || !Number.isFinite(lastActivityMs)) return false;
  return now - lastActivityMs > IDLE_TIMEOUT_MS;
}

/** Parse the raw last-activity cookie value into a timestamp. */
export function parseLastActivity(
  value?: string | null
): number | null {
  if (!value) return null;
  const timestamp = Number(value);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
}
