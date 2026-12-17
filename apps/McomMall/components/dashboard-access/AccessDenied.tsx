'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  LifeBuoy,
  Loader2,
  LockKeyhole,
  RotateCw,
} from 'lucide-react';
import type { Surface } from '@mcommall/dashboard-access';
import { Button } from '@/components/ui/button';

interface AccessDeniedProps {
  pageLabel?: string | null;
  surface?: Surface | null;
  variant?: 'disabled' | 'unavailable' | 'unsupported';
  onRetry?: () => void | Promise<void>;
  isRetrying?: boolean;
  onBack?: () => void;
  supportHref?: string | null;
  preview?: boolean;
}

const surfaceLabel: Record<Surface, string> = {
  customer: 'customer',
  business: 'business',
};

export function AccessDenied({
  pageLabel,
  surface,
  variant = 'disabled',
  onRetry,
  isRetrying = false,
  onBack,
  supportHref,
  preview = false,
}: AccessDeniedProps) {
  const reduceMotion = useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [variant, pageLabel]);

  const isDisabled = variant === 'disabled';
  const title = isDisabled
    ? "This page isn't available right now"
    : variant === 'unsupported'
      ? "This dashboard isn't available"
      : "This page isn't available for your account";

  const description = isDisabled
    ? `${pageLabel ? `McomMall has turned off ${pageLabel}` : 'McomMall has turned off this page'}${
        surface ? ` for ${surfaceLabel[surface]} accounts` : ''
      }. You don't have access to this page at the moment. It will be available again once it's turned back on.`
    : variant === 'unsupported'
      ? 'Sign in with a customer or business account to use this dashboard.'
      : "This page doesn't exist or isn't part of your dashboard. Check the link and try again.";

  const enter = reduceMotion
    ? { initial: false as const, animate: { opacity: 1, y: 0 } }
    : {
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] as const },
      };

  return (
    <motion.div
      {...enter}
      className="flex min-h-[calc(100vh-10rem)] w-full items-center justify-center px-3 py-8 sm:px-6"
      data-testid="dashboard-access-denied"
      data-access-reason={variant}
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-[2rem] border border-orange-100/80 bg-white px-6 py-10 text-center shadow-[0_24px_70px_-32px_rgba(234,88,12,0.35)] sm:px-10 sm:py-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-gradient-to-br from-orange-100 via-amber-50 to-transparent blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-gradient-to-tr from-orange-50 via-rose-50 to-transparent blur-2xl"
        />

        <div
          className="relative mx-auto mb-7 flex h-44 w-44 items-center justify-center"
          aria-hidden="true"
        >
          <motion.div
            className="absolute inset-0 rounded-full bg-gradient-to-br from-orange-100 via-amber-50 to-white"
            animate={
              reduceMotion ? undefined : { scale: [1, 1.035, 1] }
            }
            transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
          />
          <div className="absolute inset-5 rounded-full border border-dashed border-orange-200/90" />
          <div className="absolute inset-10 rounded-full bg-white shadow-[0_16px_40px_-18px_rgba(234,88,12,0.55)] ring-1 ring-orange-100" />

          <motion.div
            className="absolute left-5 top-9 h-2.5 w-2.5 rounded-full bg-orange-300"
            animate={reduceMotion ? undefined : { y: [0, -8, 0], opacity: [0.65, 1, 0.65] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="absolute right-4 top-20 h-3 w-3 rounded-full bg-amber-300"
            animate={reduceMotion ? undefined : { y: [0, 7, 0], opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
          />
          <motion.div
            className="absolute bottom-7 left-12 h-2 w-2 rounded-full bg-rose-300"
            animate={reduceMotion ? undefined : { y: [0, -5, 0], opacity: [0.55, 1, 0.55] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
          />

          <motion.div
            className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-500/30"
            initial={reduceMotion ? false : { scale: 0.7, rotate: -10, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 260, damping: 18, delay: 0.1 }
            }
          >
            <LockKeyhole className="h-7 w-7" strokeWidth={2.2} />
          </motion.div>

          <span className="absolute bottom-4 right-4 flex h-7 w-7 items-center justify-center rounded-full border-4 border-white bg-orange-100">
            <span className="h-2 w-2 rounded-full bg-orange-500" />
          </span>
        </div>

        <div className="relative">
          <span className="inline-flex items-center rounded-full border border-orange-200/80 bg-orange-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-orange-700">
            {isDisabled ? 'Access restricted' : 'Dashboard access'}
          </span>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="mt-4 text-balance text-2xl font-extrabold tracking-tight text-slate-900 outline-none sm:text-[1.8rem]"
          >
            {title}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-pretty text-sm leading-6 text-slate-600 sm:text-[15px]">
            {description}
          </p>
        </div>

        <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {onBack ? (
            <Button
              type="button"
              onClick={onBack}
              className="h-11 w-full rounded-xl bg-orange-500 px-5 font-semibold text-white shadow-md shadow-orange-500/25 hover:bg-orange-600 sm:w-auto"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Dashboard
            </Button>
          ) : (
            <Button
              asChild
              className="h-11 w-full rounded-xl bg-orange-500 px-5 font-semibold text-white shadow-md shadow-orange-500/25 hover:bg-orange-600 sm:w-auto"
            >
              <Link href="/dashboard">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Dashboard
              </Link>
            </Button>
          )}

          {onRetry && isDisabled ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => void onRetry()}
              disabled={isRetrying}
              className="h-11 w-full rounded-xl border-slate-200 px-5 font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto"
            >
              {isRetrying ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RotateCw className="mr-2 h-4 w-4" />
              )}
              Try again
            </Button>
          ) : null}
        </div>

        {supportHref ? (
          <a
            href={supportHref}
            className="relative mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 underline-offset-4 transition-colors hover:text-orange-700 hover:underline"
          >
            <LifeBuoy className="h-3.5 w-3.5" />
            Contact Support
          </a>
        ) : null}

        {preview ? (
          <p className="relative mt-6 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">
            Preview only — no real data
          </p>
        ) : null}
      </div>
    </motion.div>
  );
}
