'use client';

import Link from 'next/link';
import { ArrowUpRight, LockKeyhole, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCapabilityContext } from './CapabilityProvider';
import { CapabilityResourceKey } from '@/service/system/types';

const RESOURCE_LABELS: Record<CapabilityResourceKey, string> = {
  products: 'products',
  services: 'services',
  coupons: 'coupons',
  vouchers: 'vouchers',
  giftCards: 'gift cards',
  loyaltyPrograms: 'loyalty programmes',
  promotionalProductImports: 'promotional products',
  promotionalServiceImports: 'promotional services',
};

interface CapabilityLockedNoticeProps {
  resource: CapabilityResourceKey;
  title?: string;
  description?: string;
}

export function CapabilityLockedNotice({
  resource,
  title,
  description,
}: CapabilityLockedNoticeProps) {
  const { data } = useCapabilityContext();
  const label = RESOURCE_LABELS[resource];

  return (
    <div className="rounded-3xl border border-dashed border-orange-200 bg-orange-50/60 p-8 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-orange-600 shadow-sm">
        <LockKeyhole className="h-7 w-7" />
      </span>
      <h2 className="mt-4 text-xl font-extrabold text-slate-900">
        {title ?? `${label[0].toUpperCase()}${label.slice(1)} are not included in your current plan`}
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
        {description ??
          `Your market plan does not allow you to create ${label}. Upgrade your plan or activate an access pass to unlock this section.`}
      </p>
      {data?.planName ? (
        <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Current plan: {data.planName}
        </p>
      ) : null}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button asChild className="bg-orange-600 hover:bg-orange-700">
          <Link href="/dashboard/subscription">
            <Sparkles className="mr-2 h-4 w-4" />
            View plans
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard/access-passes">
            Redeem access pass
            <ArrowUpRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function CapabilityLimitNotice({
  resource,
  action = 'create more',
}: {
  resource: CapabilityResourceKey;
  action?: string;
}) {
  const label = RESOURCE_LABELS[resource];
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      You have reached your plan limit and cannot {action} {label}. Delete or
      archive an item to free a slot, or{' '}
      <Link
        href="/dashboard/subscription"
        className="font-bold underline underline-offset-2"
      >
        upgrade your plan
      </Link>
      .
    </div>
  );
}
