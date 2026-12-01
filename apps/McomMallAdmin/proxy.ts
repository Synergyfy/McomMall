import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  LAST_ACTIVITY_COOKIE,
  isProtectedPath,
  isSessionIdle,
  isTokenExpired,
  parseLastActivity,
} from '@/lib/session';

const customerAllowedPaths = [
  '/dashboard',
  '/dashboard/my-bookings',
  '/dashboard/messages',
  '/dashboard/wallet',
  '/dashboard/my-wishlist',
  '/dashboard/reviews',
  '/dashboard/bookmarks',
  '/dashboard/my-profile',
  '/dashboard/my-subscription',
];

function redirectToLogin(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = '/';
  url.search = '';
  url.searchParams.set(
    'redirect',
    `${request.nextUrl.pathname}${request.nextUrl.search}`
  );
  return NextResponse.redirect(url);
}

export function proxy(request: NextRequest) {
  const refreshToken = request.cookies.get('mcom_mall_refresh')?.value;
  const userRole = request.cookies.get('mcom_mall_userRole')?.value;
  const lastActivity = parseLastActivity(
    request.cookies.get(LAST_ACTIVITY_COOKIE)?.value
  );
  const { pathname } = request.nextUrl;

  // Protect both /dashboard and /admin routes if user is not logged in
  // (or if the refresh token itself has expired, so a full page load cannot
  // land on an admin screen with a dead session).
  if (isProtectedPath(pathname)) {
    if (!refreshToken || isTokenExpired(refreshToken)) {
      return redirectToLogin(request);
    }

    // The session is only kept alive while the admin is active. Once the idle
    // window has lapsed the session is over, even if a previously refreshed
    // access token happens to still be within its lifetime.
    if (isSessionIdle(lastActivity)) {
      return redirectToLogin(request);
    }
  }

  // Admin route protection
  if (pathname.startsWith('/admin')) {
    if (userRole !== 'admin') {
      // Redirect non-admins away from admin pages
      return redirectToLogin(request);
    }
  }

  // Existing customer route protection
  if (userRole === 'customer') {
    const isAllowed = customerAllowedPaths.some(path =>
      pathname.startsWith(path)
    );
    if (!isAllowed && pathname.startsWith('/dashboard')) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/admin/:path*'],
};
