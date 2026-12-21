'use client';

import { CalendarDays, Clock, Ticket } from 'lucide-react';
import { VoucherProduct } from '@/service/vouchers/types';
import { CURRENCY, cn, stripHtmlText } from '@/lib/utils';
import { resolveCardImage } from '@/lib/card-image';

export const formatVoucherAmount = (value: number) =>
  `${CURRENCY}${Number.isInteger(value) ? value : value.toFixed(2)}`;

const usageLabels: Record<string, string> = {
  both: 'Online & in-store',
  online_only: 'Online only',
  instore_only: 'In-store only',
};

export function getVoucherUsageLabel(usage?: string | null) {
  return usageLabels[usage || 'both'] ?? 'Online & in-store';
}

export function getVoucherExpiryLabel(product: VoucherProduct) {
  const expiryDays = Number(product.expiryDays);
  if (Number.isFinite(expiryDays) && expiryDays > 0) {
    return `${expiryDays} day${expiryDays === 1 ? '' : 's'}`;
  }
  if (product.expiryDate) {
    const parsed = new Date(product.expiryDate);
    if (!Number.isNaN(parsed.getTime())) {
      const endOfDay = new Date(parsed);
      endOfDay.setHours(23, 59, 59, 999);
      const dateText = parsed.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });
      return endOfDay.getTime() < Date.now()
        ? `Expired ${dateText}`
        : `Ends ${dateText}`;
    }
  }
  return 'No expiry';
}

interface VoucherPreviewCardProps {
  product: VoucherProduct;
  amountLabel: string;
  badgeAmount: string;
  isGift?: boolean;
  recipientName?: string;
  className?: string;
}

export function VoucherPreviewCard({
  product,
  amountLabel,
  badgeAmount,
  isGift,
  recipientName,
  className,
}: VoucherPreviewCardProps) {
  const backgroundImage = resolveCardImage(product as any);
  const rawTextColor = product.textColor?.trim();
  const textColor =
    rawTextColor && /^#[0-9a-f]{3,8}$/i.test(rawTextColor)
      ? rawTextColor
      : undefined;
  const expiryLabel = getVoucherExpiryLabel(product);
  const usageLabel = getVoucherUsageLabel(product.usage);
  const description = stripHtmlText(product.description || '');

  return (
    <div
      className={cn(
        'relative w-full aspect-[1.586/1] overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-lg',
        className,
      )}
    >
      <div className="flex h-full">
        {/* Left dark stub */}
        <div className="relative flex w-[26%] min-w-[74px] max-w-[110px] shrink-0 flex-col items-center justify-center overflow-hidden bg-neutral-900 p-2.5 text-white">
          {backgroundImage && (
            <img
              src={backgroundImage}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-80"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/50 to-black/85" />
          <div className="relative z-10 flex flex-col items-center gap-1.5">
            <span className="text-[7px] font-bold uppercase tracking-[0.18em] text-white/70">
              Value
            </span>
            <span className="flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-white/20 bg-red-600 text-center text-[10px] font-black leading-tight text-white shadow-xl sm:h-14 sm:w-14 sm:text-[11px]">
              {badgeAmount}
            </span>
          </div>
        </div>

        {/* Main light panel */}
        <div className="relative flex min-w-0 flex-1 flex-col justify-between overflow-hidden p-3.5 sm:p-4">
          {backgroundImage ? (
            <>
              <img
                src={backgroundImage}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-br from-white/90 via-white/65 to-white/35" />
            </>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-orange-50 via-white to-amber-50" />
          )}

          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[7px] font-black uppercase tracking-[0.22em] text-orange-600">
                Official Voucher
              </p>
              <h3 className="mt-1 line-clamp-2 text-base font-black leading-tight text-slate-900 sm:text-lg">
                {product.name || 'Voucher'}
              </h3>
              {isGift && recipientName?.trim() && (
                <p className="mt-0.5 truncate text-[10px] font-semibold text-orange-700">
                  For {recipientName.trim()}
                </p>
              )}
            </div>
            <Ticket className="h-4 w-4 shrink-0 text-slate-400" />
          </div>

          <div className="relative z-10 min-w-0">
            <h4
              className="text-lg font-black uppercase leading-none tracking-tight text-slate-900 sm:text-xl"
              style={textColor ? { color: textColor } : undefined}
            >
              VOUCHER
            </h4>
            {description && (
              <p className="mt-1 line-clamp-2 text-[9px] font-medium leading-snug text-slate-600">
                {description}
              </p>
            )}
          </div>

          <div className="relative z-10 flex items-end justify-between gap-2">
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-2.5 w-2.5" /> {expiryLabel}
              </span>
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-2.5 w-2.5" /> {usageLabel}
              </span>
            </p>
            <p className="shrink-0 text-lg font-black leading-none text-slate-900 sm:text-xl">
              {amountLabel}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default VoucherPreviewCard;
