'use client';

import { CalendarDays, ShieldCheck, Tag, Ticket } from 'lucide-react';
import { CURRENCY, cn } from '@/lib/utils';
import { DiscountType } from '@/service/coupons/types';

interface CouponFormPreviewProps {
  title?: string;
  code?: string;
  description?: string;
  discountType?: DiscountType | '';
  discountValue?: string | number;
  expiresAt?: string | null;
  backgroundImage?: string | null;
  minSpend?: string | number | null;
  maxSpend?: string | number | null;
  individualUseOnly?: boolean;
  className?: string;
}

export function CouponFormPreview({
  title,
  code,
  description,
  discountType,
  discountValue,
  expiresAt,
  backgroundImage,
  minSpend,
  maxSpend,
  individualUseOnly,
  className,
}: CouponFormPreviewProps) {
  const isPercentage = discountType === DiscountType.PERCENTAGE;
  const numericDiscount = Number(discountValue);
  const hasDiscount =
    Number.isFinite(numericDiscount) && numericDiscount > 0;
  const discountLabel = hasDiscount
    ? isPercentage
      ? `${numericDiscount}% OFF`
      : `${CURRENCY}${numericDiscount.toFixed(2)} OFF`
    : 'Coupon';

  let expiryLabel = 'No expiry';
  if (expiresAt) {
    const parsed = new Date(expiresAt);
    if (!Number.isNaN(parsed.getTime())) {
      expiryLabel = `Expires ${parsed.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })}`;
    }
  }

  const minSpendNumber = Number(minSpend);
  const maxSpendNumber = Number(maxSpend);
  const hasMinSpend =
    minSpend !== '' &&
    minSpend != null &&
    Number.isFinite(minSpendNumber) &&
    minSpendNumber > 0;
  const hasMaxSpend =
    maxSpend !== '' &&
    maxSpend != null &&
    Number.isFinite(maxSpendNumber) &&
    maxSpendNumber > 0;

  return (
    <div
      className={cn(
        'relative w-full aspect-[1.786/1] overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-lg',
        className,
      )}
    >
      {backgroundImage ? (
        <img
          src={backgroundImage}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-[#1c1917] via-[#431407] to-[#f58220]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/25" />

      <div className="relative z-10 flex h-full flex-col justify-between p-4 text-white sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[8px] font-black uppercase tracking-[0.18em] text-white backdrop-blur-sm">
              <Ticket className="h-2.5 w-2.5" /> Coupon
            </span>
            <h3 className="mt-1.5 line-clamp-2 text-lg font-black leading-tight text-white drop-shadow sm:text-xl">
              {title?.trim() || 'Your coupon title'}
            </h3>
            {description?.trim() && (
              <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-white/75">
                {description.trim()}
              </p>
            )}
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2 py-1 text-[8px] font-black uppercase tracking-wider text-white backdrop-blur-sm">
            <Tag className="h-2.5 w-2.5" />
            {isPercentage ? 'Percentage' : 'Fixed'}
          </span>
        </div>

        <div className="text-center">
          <p className="text-2xl font-black leading-none tracking-tight text-white drop-shadow sm:text-3xl">
            {discountLabel}
          </p>
        </div>

        <div className="flex items-end justify-between gap-2 border-t border-dashed border-white/25 pt-2">
          <div className="min-w-0">
            <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-white/55">
              Code
            </p>
            <p className="truncate font-mono text-sm font-black tracking-widest text-white">
              {code?.trim().toUpperCase() || 'COUPONCODE'}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[8px] font-bold uppercase tracking-wide text-white/70">
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-2.5 w-2.5" /> {expiryLabel}
              </span>
              {hasMinSpend && (
                <span className="rounded-full bg-white/15 px-1.5 py-0.5">
                  Min {CURRENCY}
                  {minSpendNumber}
                </span>
              )}
              {hasMaxSpend && (
                <span className="rounded-full bg-white/15 px-1.5 py-0.5">
                  Max {CURRENCY}
                  {maxSpendNumber}
                </span>
              )}
              {individualUseOnly && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-1.5 py-0.5">
                  <ShieldCheck className="h-2.5 w-2.5" /> Solo use
                </span>
              )}
            </div>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
            <Ticket className="h-4 w-4 text-white" />
          </span>
        </div>
      </div>
    </div>
  );
}

export default CouponFormPreview;
