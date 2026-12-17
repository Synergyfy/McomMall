'use client';

import { ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AlertTriangle, Loader2, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDashboardAccess } from './DashboardAccessProvider';
import { AccessDenied } from './AccessDenied';

function GateSkeleton() {
  return (
    <div
      className="space-y-5 p-2 sm:p-4"
      data-testid="dashboard-access-loading"
      aria-busy="true"
      aria-label="Checking page access"
    >
      <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
        Checking your dashboard access…
      </div>
      <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200/70" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-32 animate-pulse rounded-2xl border border-slate-100 bg-white/80"
          />
        ))}
      </div>
      <div className="h-56 animate-pulse rounded-2xl border border-slate-100 bg-white/70" />
    </div>
  );
}

export function DashboardAccessGate({ children }: { children: ReactNode }) {
  const {
    status,
    snapshot,
    getRouteGate,
    refresh,
    isRefetching,
    canAccessPage,
    errorMessage,
  } = useDashboardAccess();
  const pathname = usePathname();
  const router = useRouter();

  if (status === 'unauthenticated') {
    return <GateSkeleton />;
  }

  if (status === 'unsupported') {
    return (
      <AccessDenied
        variant="unsupported"
        onBack={() => router.push('/')}
      />
    );
  }

  if (status === 'loading') {
    return <GateSkeleton />;
  }

  if (status === 'error' || !snapshot) {
    return (
      <div
        className="flex min-h-[18rem] items-center justify-center p-4"
        data-testid="dashboard-access-error"
      >
        <div className="w-full max-w-md rounded-2xl border border-rose-100 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            We couldn&apos;t check your dashboard access
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {errorMessage ||
              'Please check your connection and try again. Your dashboard is locked until access can be verified.'}
          </p>
          <Button
            type="button"
            onClick={() => void refresh()}
            disabled={isRefetching}
            className="mt-5 rounded-xl bg-orange-500 font-semibold text-white hover:bg-orange-600"
          >
            {isRefetching ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RotateCw className="mr-2 h-4 w-4" />
            )}
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const gate = getRouteGate(pathname);
  if (!gate.resolution || !gate.decision) {
    return (
      <AccessDenied
        variant="unavailable"
        onRetry={refresh}
        isRetrying={isRefetching}
        onBack={() => router.push('/dashboard')}
        supportHref={canAccessPage('main.support-tickets') ? '/dashboard/support-tickets' : '/contact-us'}
      />
    );
  }

  if (!gate.decision.allowed) {
    return (
      <AccessDenied
        pageLabel={gate.pageLabel}
        surface={snapshot.surface}
        variant="disabled"
        onRetry={refresh}
        isRetrying={isRefetching}
        onBack={() => router.push('/dashboard')}
        supportHref={canAccessPage('main.support-tickets') ? '/dashboard/support-tickets' : '/contact-us'}
      />
    );
  }

  return <>{children}</>;
}
