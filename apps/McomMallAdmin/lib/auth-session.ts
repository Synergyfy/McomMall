'use client';

import Cookies from 'js-cookie';
import {
  LAST_ACTIVITY_COOKIE,
  isProtectedPath,
  parseLastActivity,
} from './session';

const ACTIVITY_COOKIE_DAYS = 7;

const activityCookieOptions = (): Cookies.CookieAttributes => ({
  path: '/',
  sameSite: 'lax',
  secure:
    typeof window !== 'undefined' && window.location.protocol === 'https:',
  expires: ACTIVITY_COOKIE_DAYS,
});

/** Record the moment of the latest admin interaction. */
export function markActivity(timestamp = Date.now()): void {
  if (typeof window === 'undefined') return;
  Cookies.set(LAST_ACTIVITY_COOKIE, String(timestamp), activityCookieOptions());
}

/** Timestamp of the latest admin interaction, or null when unknown. */
export function getLastActivity(): number | null {
  if (typeof window === 'undefined') return null;
  return parseLastActivity(Cookies.get(LAST_ACTIVITY_COOKIE));
}

export function clearActivity(): void {
  if (typeof window === 'undefined') return;
  Cookies.remove(LAST_ACTIVITY_COOKIE, { path: '/' });
}

/**
 * Send the admin to the sign-in page when the session ends.
 *
 * A full navigation is intentional: it clears Redux/React Query state so an
 * expired session cannot leak stale admin data into the next login.
 */
export function redirectToLogin(): void {
  if (typeof window === 'undefined') return;

  const { pathname, search } = window.location;
  if (!isProtectedPath(pathname)) return;

  const url = new URL('/', window.location.origin);
  url.searchParams.set('redirect', `${pathname}${search}`);
  window.location.replace(url.toString());
}
