'use client';

import Link from 'next/link';
import { ArrowUpRight, BadgePercent, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { getTakedealsClickUrl } from '@/service/takedeals/hook';
import { PublicTakedealsOffer } from '@/service/takedeals/types';
import TakedealsDisclosure from './TakedealsDisclosure';

interface TakedealsOfferCardProps {
  offer: PublicTakedealsOffer;
  source?: string;
  className?: string;
  compact?: boolean;
  /** Business-only offers authenticate the click instead of using an anchor. */
  onCtaClick?: (offer: PublicTakedealsOffer) => void | Promise<void>;
  ctaLoading?: boolean;
  /** Show the affiliate commission disclosure in the card footer. */
  showCommission?: boolean;
}

export default function TakedealsOfferCard({
  offer,
  source = 'deals',
  className,
  compact = false,
  onCtaClick,
  ctaLoading = false,
  showCommission = true,
}: TakedealsOfferCardProps) {
  const image = offer.images?.[0];
  const href = getTakedealsClickUrl(offer.id, {
    source,
    placement: offer.placement,
  });
  const ctaLabel =
    offer.promotionMethod === 'whole_merchant'
      ? 'Visit website'
      : offer.offerType === 'coupon' || offer.offerType === 'deal'
        ? 'View deal'
        : 'Shop now';
  const merchantLabel = offer.merchantName || 'External merchant';

  return (
    <div
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg',
        className,
      )}
    >
      <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden border-b border-slate-100 bg-gradient-to-br from-slate-100 via-white to-emerald-50/40">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={offer.title}
            className="h-full w-full object-contain p-5 transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="flex flex-col items-center gap-1.5 text-emerald-700/50">
            <BadgePercent className="h-9 w-9" />
            <span className="text-[10px] font-bold uppercase tracking-widest">
              Affiliate offer
            </span>
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <Badge className="border-0 bg-emerald-600 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm hover:bg-emerald-600">
            {offer.sourceLabel}
          </Badge>
          {!compact && (
            <Badge
              variant="outline"
              className="border-slate-200 bg-white/90 text-[10px] font-bold uppercase text-slate-700"
            >
              {offer.offerType}
            </Badge>
          )}
        </div>
        {offer.isFeatured && (
          <div className="absolute right-3 top-3 rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-white shadow">
            Featured
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="mb-1 line-clamp-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
          {offer.offerType} · From {merchantLabel}
        </p>
        <h3 className="line-clamp-2 text-base font-bold leading-snug text-gray-900">
          {offer.title}
        </h3>
        {!compact && (offer.shortDescription || offer.description) && (
          <p className="mt-2 line-clamp-2 text-sm text-gray-500">
            {offer.shortDescription || offer.description}
          </p>
        )}

        {offer.couponCode && (
          <div className="mt-2.5 inline-flex w-fit items-center gap-1.5 rounded-lg border border-dashed border-emerald-300 bg-emerald-50 px-2.5 py-1">
            <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-600">
              Code
            </span>
            <code className="text-xs font-black tracking-wide text-emerald-900">
              {offer.couponCode}
            </code>
          </div>
        )}

        {offer.endDate && (
          <p className="mt-2 text-xs text-gray-400">
            Available until {new Date(offer.endDate).toLocaleDateString()}
          </p>
        )}

        <div className="mt-auto pt-4">
          {onCtaClick ? (
            <button
              type="button"
              onClick={() => onCtaClick(offer)}
              disabled={ctaLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-70"
            >
              {ctaLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUpRight className="h-4 w-4" />
              )}
              <span className="truncate">{ctaLabel}</span>
            </button>
          ) : (
            <Link
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
            >
              <span className="truncate">{ctaLabel}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </Link>
          )}
          {!compact && (
            <TakedealsDisclosure compact showCommission={showCommission} />
          )}
        </div>
      </div>
    </div>
  );
}
