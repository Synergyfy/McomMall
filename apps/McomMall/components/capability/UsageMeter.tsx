'use client';

import { Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  formatQuotaLimit,
  quotaPercent,
  useCapability,
} from './CapabilityProvider';
import { CapabilityResourceKey } from '@/service/system/types';

interface UsageMeterProps {
  resource: CapabilityResourceKey;
  label?: string;
  className?: string;
  compact?: boolean;
}

export function UsageMeter({
  resource,
  label,
  className,
  compact = false,
}: UsageMeterProps) {
  const capability = useCapability(resource);

  if (capability.isLoading) {
    return null;
  }

  if (!capability.allowed) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-500',
          className,
        )}
      >
        <Lock className="h-3.5 w-3.5" />
        {label ?? 'Not included in your plan'}
      </span>
    );
  }

  if (capability.unlimited) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700',
          className,
        )}
      >
        Unlimited
      </span>
    );
  }

  return (
    <div className={cn('min-w-[150px]', className)}>
      <div className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-600">
        <span>
          {capability.used} of {formatQuotaLimit(capability.limit)} used
        </span>
        {capability.locked > 0 ? (
          <span className="inline-flex items-center gap-1 text-amber-600">
            <Lock className="h-3 w-3" />
            {capability.locked} locked
          </span>
        ) : null}
      </div>
      {!compact ? (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              capability.canCreate ? 'bg-orange-500' : 'bg-amber-500',
            )}
            style={{
              width: `${quotaPercent(capability.used, capability.limit)}%`,
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
