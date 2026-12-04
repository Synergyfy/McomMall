'use client';

import { useEffect, useRef } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

interface QuotaControlProps {
  label: string;
  description?: string;
  /** Omit to render a limit-only control (images, featured slots). */
  allowed?: boolean;
  onAllowedChange?: (allowed: boolean) => void;
  limit: number;
  onLimitChange: (limit: number) => void;
  className?: string;
}

/**
 * One resource inside the plan / access-pass quota editor.
 *
 * The toggle turns the resource on or off. When it is on, the admin can set a
 * finite count or tick Unlimited (stored as -1, which the API already treats
 * as unlimited).
 */
export function QuotaControl({
  label,
  description,
  allowed,
  onAllowedChange,
  limit,
  onLimitChange,
  className,
}: QuotaControlProps) {
  const showToggle = typeof allowed === 'boolean' && !!onAllowedChange;
  const enabled = showToggle ? allowed : true;
  const unlimited = limit === -1;
  const lastFiniteRef = useRef(limit >= 0 ? limit : 0);

  useEffect(() => {
    if (limit >= 0) lastFiniteRef.current = limit;
  }, [limit]);

  const handleUnlimited = (checked: boolean) => {
    if (checked) {
      if (limit >= 0) lastFiniteRef.current = limit;
      onLimitChange(-1);
      return;
    }
    onLimitChange(lastFiniteRef.current);
  };

  return (
    <div
      className={cn(
        'rounded-xl border border-slate-200 p-3 transition-colors',
        enabled ? 'bg-white' : 'bg-slate-50/80',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className={cn(
              'text-sm font-semibold',
              enabled ? 'text-slate-800' : 'text-slate-400',
            )}
          >
            {label}
          </p>
          {description ? (
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              {description}
            </p>
          ) : null}
        </div>
        {showToggle ? (
          <Switch
            checked={allowed}
            onCheckedChange={onAllowedChange}
            aria-label={`Allow ${label}`}
          />
        ) : null}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Input
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={unlimited ? '' : limit}
          placeholder="Unlimited"
          disabled={!enabled || unlimited}
          onChange={(event) => {
            const next = Number.parseInt(event.target.value || '0', 10);
            onLimitChange(Number.isFinite(next) ? Math.max(0, next) : 0);
          }}
          className="h-10 w-24"
          aria-label={`${label} limit`}
        />
        <label
          className={cn(
            'flex cursor-pointer items-center gap-2 text-xs font-medium',
            enabled ? 'text-slate-600' : 'cursor-not-allowed text-slate-400',
          )}
        >
          <Checkbox
            checked={unlimited}
            disabled={!enabled}
            onCheckedChange={(checked) => handleUnlimited(checked === true)}
            aria-label={`${label} unlimited`}
          />
          Unlimited
        </label>
      </div>
      {!enabled ? (
        <p className="mt-2 text-[11px] font-medium text-slate-400">
          Turn this on to set a limit.
        </p>
      ) : null}
    </div>
  );
}

/** Shared grid wrapper so both admin builders look identical. */
export function QuotaGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}

/** Kept for callers that need a plain field label. */
export function QuotaLabel({ children }: { children: React.ReactNode }) {
  return <Label className="text-xs text-slate-500">{children}</Label>;
}
