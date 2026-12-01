'use client';

import Link from 'next/link';
import {
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Ticket,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  useDeactivateAccessPassPlan,
  useGetAccessPassPlans,
} from '@/service/access-passes/hook';
import {
  AccessPassPlan,
  formatAccessPassPrice,
} from '@/service/access-passes/types';

function allowsQuota(
  toggle: boolean | undefined,
  limit: number | undefined,
): boolean {
  if (typeof toggle === 'boolean') return toggle;
  return limit === -1 || (limit ?? 0) > 0;
}

function PlanCard({
  plan,
  onDeactivate,
  busy,
}: {
  plan: AccessPassPlan;
  onDeactivate: (plan: AccessPassPlan) => void;
  busy: boolean;
}) {
  const quotas = plan.configuration?.quotas;
  const flags = plan.configuration?.featureFlags;

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 bg-gradient-to-br from-white to-orange-50/40 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-lg font-black text-slate-900">
              {plan.name}
            </h3>
            <p className="mt-0.5 font-mono text-[11px] text-slate-400">
              {plan.slug}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xl font-black text-slate-900">
              {formatAccessPassPrice(plan)}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              one-off
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge
            className={
              plan.isActive
                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-500 hover:bg-slate-100'
            }
          >
            {plan.isActive ? 'Active' : 'Inactive'}
          </Badge>
          <Badge variant="secondary">
            {plan.durationDays} days
          </Badge>
          {plan.purchaseEnabled ? (
            <Badge variant="outline" className="border-orange-200 text-orange-700">
              Buyable
            </Badge>
          ) : null}
          {plan.codeRedemptionEnabled ? (
            <Badge variant="outline" className="border-indigo-200 text-indigo-700">
              Codes
            </Badge>
          ) : null}
          {plan.visibility === 'hidden' ? (
            <Badge variant="outline" className="border-slate-200 text-slate-500">
              <EyeOff className="h-3 w-3" /> Hidden
            </Badge>
          ) : (
            <Badge variant="outline" className="border-slate-200 text-slate-500">
              <Eye className="h-3 w-3" /> Public
            </Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        {plan.description ? (
          <p className="mb-3 line-clamp-2 text-sm text-slate-600">
            {plan.description}
          </p>
        ) : null}

        {plan.features?.length ? (
          <ul className="mb-3 space-y-1.5">
            {plan.features.slice(0, 3).map((feature) => (
              <li
                key={feature}
                className="flex items-start gap-2 text-sm text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                {feature}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-auto grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs text-slate-600">
          <div>
            Products:{' '}
            <strong>
              {quotas?.allowProductListing
                ? quotas.maxProducts === -1
                  ? 'Unlimited'
                  : quotas.maxProducts
                : 'Off'}
            </strong>
          </div>
          <div>
            Services:{' '}
            <strong>
              {quotas?.allowServiceListing
                ? quotas.maxServices === -1
                  ? 'Unlimited'
                  : quotas.maxServices
                : 'Off'}
            </strong>
          </div>
          <div>
            Coupons:{' '}
            <strong>
              {allowsQuota(
                quotas?.allowCouponCreation,
                quotas?.maxCouponTemplates,
              )
                ? quotas.maxCouponTemplates === -1
                  ? 'Unlimited'
                  : quotas?.maxCouponTemplates ?? 0
                : 'Off'}
            </strong>
          </div>
          <div>
            Vouchers:{' '}
            <strong>
              {allowsQuota(
                quotas?.allowVoucherCreation,
                quotas?.maxVoucherTemplates,
              )
                ? quotas.maxVoucherTemplates === -1
                  ? 'Unlimited'
                  : quotas?.maxVoucherTemplates ?? 0
                : 'Off'}
            </strong>
          </div>
          <div>
            Gift cards:{' '}
            <strong>
              {allowsQuota(
                quotas?.allowGiftCardCreation,
                quotas?.maxGiftCardTemplates,
              )
                ? quotas.maxGiftCardTemplates === -1
                  ? 'Unlimited'
                  : quotas?.maxGiftCardTemplates ?? 0
                : 'Off'}
            </strong>
          </div>
          <div>
            Loyalty:{' '}
            <strong>
              {allowsQuota(
                quotas?.allowLoyaltyPrograms,
                quotas?.maxLoyaltyPrograms,
              )
                ? quotas.maxLoyaltyPrograms === -1
                  ? 'Unlimited'
                  : quotas?.maxLoyaltyPrograms ?? 0
                : 'Off'}
            </strong>
          </div>
          <div className="col-span-2 flex flex-wrap gap-1.5 pt-1">
            {flags?.advancedAnalytics ? (
              <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-700">
                Analytics
              </span>
            ) : null}
            {flags?.priorityInSearch ? (
              <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-700">
                Priority search
              </span>
            ) : null}

          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onDeactivate(plan)}
            disabled={!plan.isActive || busy}
            className="h-10 flex-1 text-slate-700"
          >
            {plan.isActive ? (
              <>
                <XCircle className="h-4 w-4" />
                Deactivate
              </>
            ) : (
              <>
                <BadgeCheck className="h-4 w-4" />
                Deactivated
              </>
            )}
          </Button>
        </div>
      </div>
    </article>
  );
}

export default function AccessPassesAdminPage() {
  const { data: plans, isLoading } = useGetAccessPassPlans();
  const deactivate = useDeactivateAccessPassPlan();

  const list = plans ?? [];
  const active = list.filter((plan) => plan.isActive).length;
  const buyable = list.filter(
    (plan) => plan.isActive && plan.purchaseEnabled,
  ).length;
  const codeable = list.filter(
    (plan) => plan.isActive && plan.codeRedemptionEnabled,
  ).length;

  const handleDeactivate = async (plan: AccessPassPlan) => {
    if (
      !window.confirm(
        `Deactivate "${plan.name}"? Existing holders keep access until their pass expires.`,
      )
    ) {
      return;
    }
    await deactivate.mutateAsync(plan.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-600 text-white shadow-lg shadow-orange-600/20">
              <Ticket className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Access Passes
              </h1>
              <p className="text-sm text-slate-500">
                Create prepaid, fixed-duration bundles of limits and features.
              </p>
            </div>
          </div>
        </div>
        <Button asChild className="h-11 bg-orange-600 text-white hover:bg-orange-700">
          <Link href="/admin/access-passes/new">
            <Plus className="h-4 w-4" />
            Create access pass
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: 'Total passes',
            value: list.length,
            icon: Ticket,
            tone: 'bg-slate-900 text-white',
          },
          {
            label: 'Active',
            value: active,
            icon: CheckCircle2,
            tone: 'bg-emerald-50 text-emerald-700',
          },
          {
            label: 'Buyable',
            value: buyable,
            icon: CreditCard,
            tone: 'bg-orange-50 text-orange-700',
          },
          {
            label: 'Code redeemable',
            value: codeable,
            icon: KeyRound,
            tone: 'bg-indigo-50 text-indigo-700',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tone}`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <p className="mt-3 text-2xl font-black text-slate-900">
                {card.value}
              </p>
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
            </div>
          );
        })}
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-80 animate-pulse rounded-2xl bg-slate-100"
            />
          ))}
        </div>
      ) : list.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              onDeactivate={handleDeactivate}
              busy={
                deactivate.isPending && deactivate.variables === plan.id
              }
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
            <Ticket className="h-7 w-7" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            No access passes yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            Create a prepaid pass with its own price, duration, quotas and
            feature flags.
          </p>
          <Button asChild className="mt-4 h-11 bg-orange-600 text-white hover:bg-orange-700">
            <Link href="/admin/access-passes/new">
              <Plus className="h-4 w-4" />
              Create access pass
            </Link>
          </Button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500 shadow-sm">
        <p className="flex items-start gap-2">
          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          Deactivating a pass stops new purchases and redemptions. Existing
          holders keep their access until the grant expires.
        </p>
      </div>
    </div>
  );
}
