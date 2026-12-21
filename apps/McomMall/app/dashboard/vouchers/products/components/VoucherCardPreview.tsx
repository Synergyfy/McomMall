'use client';

import React from 'react';
import { useWatch, Control } from 'react-hook-form';
import { CreateVoucherProductDto } from '@/service/vouchers/types';
import { CURRENCY } from '@/lib/utils';
import { extractFile } from '@/lib/image-crop';
import {
  Clock,
  Gift,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react';

export interface VoucherCardPreviewValues {
  name?: string;
  description?: string;
  fixedAmounts?: Array<number | string> | null;
  allowCustomAmount?: boolean | null;
  minCustomAmount?: number | string | null;
  maxCustomAmount?: number | string | null;
  expiryDays?: number | string | null;
  expiryDate?: string | null;
  usage?: string | null;
  allowPartialRedemption?: boolean | null;
  bonusAmount?: number | string | null;
  bonusThreshold?: number | string | null;
  allowReloading?: boolean | null;
  allowGifting?: boolean | null;
  allowSharing?: boolean | null;
  isEnabled?: boolean | null;
  backgroundImage?: unknown;
  textColor?: string | null;
  valueType?: string | null;
  value?: number | string | null;
}

/**
 * Turns any supported background-image value (remote URL, File, FileList or
 * array of files/URLs) into a displayable source and cleans up object URLs.
 */
export function useVoucherImagePreview(value: unknown): string | null {
  const [preview, setPreview] = React.useState<string | null>(null);

  React.useEffect(() => {
    const file = extractFile(value);
    let objectUrl: string | null = null;

    if (file) {
      objectUrl = URL.createObjectURL(file);
      setPreview(objectUrl);
    } else if (typeof value === 'string' && value.trim()) {
      setPreview(value);
    } else if (Array.isArray(value)) {
      const firstUrl = value.find(
        (entry) => typeof entry === 'string' && entry.trim(),
      );
      setPreview(typeof firstUrl === 'string' ? firstUrl : null);
    } else {
      setPreview(null);
    }

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [value]);

  return preview;
}

const formatAmount = (value: number) =>
  Number.isInteger(value) ? value.toString() : value.toFixed(2);

export function getVoucherPreviewSummary(values: VoucherCardPreviewValues) {
  const fixedAmounts = (values.fixedAmounts ?? [])
    .map((amount) => Number(amount))
    .filter((amount) => Number.isFinite(amount) && amount > 0);
  const minCustom = Number(values.minCustomAmount);
  const maxCustom = Number(values.maxCustomAmount);
  const allowCustom = Boolean(values.allowCustomAmount);

  const fixedLabel = fixedAmounts.length
    ? `${fixedAmounts
        .slice(0, 3)
        .map((amount) => `${CURRENCY}${formatAmount(amount)}`)
        .join(' · ')}${
        fixedAmounts.length > 3 ? ` +${fixedAmounts.length - 3}` : ''
      }`
    : '';

  const customLabel = allowCustom
    ? Number.isFinite(minCustom) &&
      Number.isFinite(maxCustom) &&
      minCustom > 0 &&
      maxCustom >= minCustom
      ? `${CURRENCY}${formatAmount(minCustom)}–${CURRENCY}${formatAmount(maxCustom)}`
      : Number.isFinite(minCustom) && minCustom > 0
        ? `From ${CURRENCY}${formatAmount(minCustom)}`
        : 'Custom amount'
    : '';

  const valueType = values.valueType?.toLowerCase();
  const numericValue = Number(values.value);
  const hasFixedTypeValue =
    !fixedAmounts.length &&
    !allowCustom &&
    Number.isFinite(numericValue) &&
    numericValue > 0;
  const fixedTypeLabel = hasFixedTypeValue
    ? valueType === 'percentage' || valueType === 'percent'
      ? `${formatAmount(numericValue)}%`
      : `${CURRENCY}${formatAmount(numericValue)}`
    : '';

  const amountSummary =
    [fixedLabel, customLabel ? `Custom ${customLabel}` : '']
      .filter(Boolean)
      .join(' · ') ||
    (fixedTypeLabel
      ? valueType === 'percentage' || valueType === 'percent'
        ? `${fixedTypeLabel} off`
        : `${fixedTypeLabel} voucher`
      : 'No amount set');

  const badgeAmount = fixedAmounts.length
    ? `${CURRENCY}${formatAmount(Math.min(...fixedAmounts))}`
    : allowCustom && Number.isFinite(minCustom) && minCustom > 0
      ? `${CURRENCY}${formatAmount(minCustom)}`
      : fixedTypeLabel || '—';

  const badgeCaption =
    fixedAmounts.length > 1 || (allowCustom && fixedAmounts.length === 0)
      ? 'From'
      : hasFixedTypeValue &&
          (valueType === 'percentage' || valueType === 'percent')
        ? 'Off'
        : 'Value';

  const expiryNumber = Number(values.expiryDays);
  let expiryLabel = 'No expiry';
  if (Number.isFinite(expiryNumber) && expiryNumber > 0) {
    expiryLabel = `${formatAmount(expiryNumber)} day${expiryNumber === 1 ? '' : 's'}`;
  } else if (values.expiryDate) {
    const rawDate = values.expiryDate.trim();
    const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? new Date(`${rawDate}T00:00:00`)
      : new Date(rawDate);
    if (!Number.isNaN(parsedDate.getTime())) {
      const endOfDay = new Date(parsedDate);
      endOfDay.setHours(23, 59, 59, 999);
      const dateText = parsedDate.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });
      expiryLabel =
        endOfDay.getTime() < Date.now()
          ? `Expired ${dateText}`
          : `Ends ${dateText}`;
    }
  }

  const usageLabels: Record<string, string> = {
    both: 'Online & in-store',
    online_only: 'Online only',
    instore_only: 'In-store only',
  };
  const usageLabel = usageLabels[values.usage || 'both'] ?? 'Online & in-store';

  const features: Array<{ label: string; icon: React.ReactNode }> = [];
  if (values.allowReloading) {
    features.push({
      label: 'Reloadable',
      icon: <RefreshCw className="h-2.5 w-2.5" />,
    });
  }
  if (values.allowSharing) {
    features.push({
      label: 'Shareable',
      icon: <Share2 className="h-2.5 w-2.5" />,
    });
  }
  if (values.allowGifting) {
    features.push({
      label: 'Giftable',
      icon: <Gift className="h-2.5 w-2.5" />,
    });
  }
  if (values.allowPartialRedemption) {
    features.push({
      label: 'Partial use',
      icon: <ShieldCheck className="h-2.5 w-2.5" />,
    });
  }
  const bonus = Number(values.bonusAmount);
  if (Number.isFinite(bonus) && bonus > 0) {
    features.push({
      label: `Bonus ${CURRENCY}${formatAmount(bonus)}`,
      icon: <Gift className="h-2.5 w-2.5" />,
    });
  }

  return {
    fixedAmounts,
    allowCustom,
    amountSummary,
    badgeAmount,
    badgeCaption,
    expiryLabel,
    usageLabel,
    features,
  };
}

const Watermark = () => (
  <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.035]">
    <span className="translate-x-10 translate-y-4 rotate-[-12deg] text-[8rem] font-black uppercase leading-none text-slate-900 select-none">
      Gift
    </span>
  </div>
);

interface VoucherCardPreviewViewProps {
  values: VoucherCardPreviewValues;
  className?: string;
}

export const VoucherCardPreviewView: React.FC<VoucherCardPreviewViewProps> = ({
  values,
  className,
}) => {
  const imagePreview = useVoucherImagePreview(values.backgroundImage);
  const {
    amountSummary,
    badgeAmount,
    badgeCaption,
    expiryLabel,
    usageLabel,
    features,
  } = getVoucherPreviewSummary(values);

  const rawTextColor = values.textColor?.trim();
  const textColor =
    rawTextColor && /^#[0-9a-f]{3,8}$/i.test(rawTextColor)
      ? rawTextColor
      : undefined;

  const visibleFeatures = features.slice(0, 2);
  const extraFeatures = features.length - visibleFeatures.length;
  const isLive = values.isEnabled !== false;

  return (
    <div className={className ?? 'w-full max-w-[420px] mx-auto'}>
      <div className="relative aspect-[1.586/1] w-full overflow-hidden rounded-[1.6rem] bg-white shadow-[0_24px_50px_-24px_rgba(15,23,42,0.45)] ring-1 ring-slate-900/5">
        <div className="flex h-full">
          {/* Left stub */}
          <div className="relative flex w-[23%] shrink-0 flex-col items-center justify-between overflow-hidden bg-slate-950 px-2 py-4">
            {imagePreview && (
              <img
                src={imagePreview}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-80"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-slate-950/45 via-slate-950/55 to-slate-950/85" />
            <div className="absolute inset-y-0 right-0 w-1.5 bg-gradient-to-b from-red-500 via-red-600 to-red-800" />

            <div className="relative z-10 flex flex-col items-center gap-1">
              <div className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-[3px] border-white/20 bg-red-600 text-center shadow-xl sm:h-16 sm:w-16">
                <span className="text-[6px] font-black uppercase tracking-[0.18em] text-white/75">
                  {badgeCaption}
                </span>
                <span className="text-[11px] font-black leading-tight text-white">
                  {badgeAmount}
                </span>
              </div>
            </div>

            <div className="relative z-10 flex flex-col items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-white/35" />
              <span className="text-[6px] font-black uppercase tracking-[0.18em] text-white/35">
                Verified
              </span>
            </div>
          </div>

          {/* Main panel */}
          <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden p-3.5 pl-4 sm:p-4 sm:pl-5">
            {imagePreview && (
              <img
                src={imagePreview}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-70"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-br from-white/90 via-white/65 to-white/35" />
            <Watermark />

            <div className="relative z-10 flex h-full flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[7px] font-black uppercase tracking-[0.22em] text-red-600">
                    Digital Voucher
                  </p>
                  <h2
                    className="mt-0.5 text-2xl font-black uppercase leading-none tracking-tight text-slate-900"
                    style={textColor ? { color: textColor } : undefined}
                  >
                    Voucher
                  </h2>
                  <p className="mt-1 truncate text-[11px] font-bold text-slate-600">
                    {values.name?.trim() || 'Voucher name'}
                  </p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[7px] font-black uppercase tracking-wider ring-1 ${
                    isLive
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                      : 'bg-slate-100 text-slate-500 ring-slate-200'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isLive ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  />
                  {isLive ? 'Live' : 'Draft'}
                </span>
              </div>

              <div className="space-y-1.5">
                {(visibleFeatures.length > 0 || extraFeatures > 0) && (
                  <div className="flex flex-wrap items-center gap-1">
                    {visibleFeatures.map((feature) => (
                      <span
                        key={feature.label}
                        className="inline-flex items-center gap-1 rounded-full bg-slate-900/5 px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wide text-slate-600"
                      >
                        {feature.icon}
                        {feature.label}
                      </span>
                    ))}
                    {extraFeatures > 0 && (
                      <span className="inline-flex items-center rounded-full bg-slate-900/5 px-1.5 py-0.5 text-[7px] font-bold text-slate-500">
                        +{extraFeatures}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-end justify-between gap-2 border-t border-slate-900/10 pt-2">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-black leading-tight text-slate-900 sm:text-xs">
                      {amountSummary}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[7px] font-bold uppercase tracking-wider text-slate-400">
                      <Clock className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">
                        {expiryLabel} · {usageLabel}
                      </span>
                    </p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white/80 text-slate-300 sm:h-11 sm:w-11">
                    <QrCode className="h-6 w-6 sm:h-7 sm:w-7" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface VoucherCardPreviewProps {
  control: Control<CreateVoucherProductDto>;
}

export const VoucherCardPreview: React.FC<VoucherCardPreviewProps> = ({
  control,
}) => {
  const values = useWatch({ control }) as VoucherCardPreviewValues;
  return <VoucherCardPreviewView values={values} />;
};
