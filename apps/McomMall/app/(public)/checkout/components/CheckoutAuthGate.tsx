'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useSelector } from 'react-redux';
import { motion } from 'framer-motion';
import { Loader, Lock, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RootState } from '@/service/store/store';
import { getAccessToken, getRefreshToken } from '@/lib/auth-cookies';
import { isTokenExpired, SESSION_EVENTS } from '@/service/api';

function CheckoutAuthLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center pt-28">
      <Loader className="animate-spin text-orange-600" size={40} />
    </div>
  );
}

export default function CheckoutAuthGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/checkout';
  const searchParams = useSearchParams();
  const { accessToken } = useSelector((state: RootState) => state.auth);

  const [mounted, setMounted] = useState(false);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    setMounted(true);

    const handleExpired = () => setSignedOut(true);
    const handleRefreshed = () => setSignedOut(false);

    window.addEventListener(SESSION_EVENTS.EXPIRED, handleExpired);
    window.addEventListener(SESSION_EVENTS.REFRESHED, handleRefreshed);

    return () => {
      window.removeEventListener(SESSION_EVENTS.EXPIRED, handleExpired);
      window.removeEventListener(SESSION_EVENTS.REFRESHED, handleRefreshed);
    };
  }, []);

  if (!mounted) {
    return <CheckoutAuthLoading />;
  }

  const accessTokenCookie = getAccessToken();
  const refreshToken = getRefreshToken();
  const hasValidAccessToken =
    !signedOut &&
    ((Boolean(accessTokenCookie) && !isTokenExpired(accessTokenCookie)) ||
      (Boolean(accessToken) && !isTokenExpired(accessToken)));

  // No usable access token yet, but a refresh token is present. `useTokenRefresh`
  // will exchange it shortly; wait instead of mounting checkout without auth.
  if (!hasValidAccessToken && !signedOut && refreshToken) {
    return <CheckoutAuthLoading />;
  }

  if (!hasValidAccessToken) {
    const queryString = searchParams?.toString();
    const callbackUrl = queryString
      ? `${pathname}?${queryString}`
      : pathname;
    const signInHref = `/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`;
    const signUpHref = `/signup?role=customer&callbackUrl=${encodeURIComponent(
      callbackUrl
    )}`;

    return (
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="mx-auto max-w-2xl"
        >
          <div className="relative overflow-hidden rounded-3xl border border-gray-100 bg-white px-6 py-14 text-center shadow-sm sm:px-12">
            <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-orange-50" />
            <div className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-slate-50" />

            <div className="relative">
              <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-orange-50 ring-8 ring-orange-50/60">
                <Lock className="h-11 w-11 text-orange-500" />
              </div>

              <p className="mt-6 text-xs font-bold uppercase tracking-[0.22em] text-orange-500">
                Secure checkout
              </p>
              <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
                Sign in to continue
              </h1>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-500 sm:text-base">
                You need to be signed in before you can complete your purchase.
                Sign in to your account or create a new one to continue to
                checkout.
              </p>

              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button
                  asChild
                  size="lg"
                  className="w-full bg-orange-500 hover:bg-orange-600 sm:w-auto"
                >
                  <Link href={signInHref}>
                    <LogIn className="mr-2 h-4 w-4" />
                    Sign in
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto"
                >
                  <Link href={signUpHref}>
                    <UserPlus className="mr-2 h-4 w-4" />
                    Create an account
                  </Link>
                </Button>
              </div>

              <div className="mt-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>
                  Your checkout details will be waiting for you when you return.
                </span>
              </div>

              <p className="mt-4 text-sm text-slate-500">
                Just browsing?{' '}
                <Link
                  href="/marketplace"
                  className="font-semibold text-orange-600 transition-colors hover:text-orange-700 hover:underline"
                >
                  Continue shopping
                </Link>
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return <>{children}</>;
}
