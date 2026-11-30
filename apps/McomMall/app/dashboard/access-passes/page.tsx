'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  CreditCard,
  Gift,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  Sparkles,
  Ticket,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { StripeCheckoutForm } from '@/components/StripeCheckoutForm';
import { PayPalCheckoutButton } from '@/components/PayPalCheckoutButton';
import {
  ACCESS_PASS_CODES_KEY,
  ACCESS_PASS_ME_KEY,
  useConfirmAccessPassPurchase,
  useGetAccessPassPlans,
  useGetMyAccessPass,
  useGetMyAccessPassCodes,
  useInitiateAccessPassPurchase,
} from '@/service/access-passes/hooks';
import {
  AccessPassCodeItem,
  AccessPassFulfilmentMode,
  AccessPassPlan,
  AccessPassProvider,
  AccessPassView,
  InitiatePurchaseResult,
  formatAccessPassDate,
  formatAccessPassPrice,
  getPassProgress,
  getPassQuotaRows,
  getPlanHighlights,
} from '@/service/access-passes/types';
import { getAccessPassErrorMessage } from '@/service/access-passes/api';
import { useQueryClient } from '@tanstack/react-query';
import { useGetMyMembership } from '@/service/membership/hooks';

const RETURN_STORAGE_KEY = 'access-pass-checkout';
const ACCESS_PASS_TOAST = { position: 'top-center' as const };

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function copyText(value: string, message = 'Copied to clipboard') {
  const done = () => toast.success(message, ACCESS_PASS_TOAST);
  const fail = () =>
    toast.error('Could not copy. Please copy it manually.', ACCESS_PASS_TOAST);

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(value).then(done).catch(fail);
    return;
  }

  if (typeof document === 'undefined') return;
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    document.body.removeChild(area);
    done();
  } catch {
    fail();
  }
}

function PassSummary({
  pass,
  hasActivePlan,
}: {
  pass: AccessPassView;
  hasActivePlan: boolean;
}) {
  const progress = getPassProgress(pass);
  const quotaRows = getPassQuotaRows(pass);
  const deferredUntil =
    hasActivePlan &&
    pass.activationAfter &&
    new Date(pass.activationAfter).getTime() > Date.now()
      ? pass.activationAfter
      : null;

  return (
    <section className="overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-sm">
      <div className="relative overflow-hidden bg-gradient-to-br from-orange-700 via-orange-600 to-amber-600 p-5 text-white sm:p-7">
        <div className="pointer-events-none absolute -right-14 -top-20 h-56 w-56 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-black/5" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border-white/25 bg-white/15 text-white backdrop-blur">
                <BadgeCheck className="h-3.5 w-3.5" />
                {hasActivePlan ? 'On standby' : 'Active pass'}
              </Badge>
              <Badge className="border-white/20 bg-black/10 text-white/90">
                {pass.source === 'code'
                  ? 'Redeemed code'
                  : pass.source === 'admin'
                    ? 'Granted'
                    : pass.source === 'central'
                      ? 'Bought via MCOM Central'
                      : 'Purchased'}
              </Badge>
            </div>
            <h2 className="mt-3 truncate text-2xl font-black tracking-tight sm:text-3xl">
              {pass.planName}
            </h2>
            <p className="mt-1 text-sm text-white/85">
              Valid until {formatAccessPassDate(pass.expiresAt)}
            </p>
            {pass.externalPlanId ? (
              <p className="mt-1 font-mono text-[11px] text-white/70">
                Pass ID {pass.externalPlanId}
              </p>
            ) : null}
            {deferredUntil ? (
              <p className="mt-1 text-xs text-white/80">
                Starts after your plan on{' '}
                {formatAccessPassDate(deferredUntil)}
              </p>
            ) : null}
          </div>

          <div className="shrink-0 rounded-2xl bg-white/15 px-4 py-3 text-left backdrop-blur-sm sm:text-right">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">
              Days remaining
            </p>
            <p className="text-4xl font-black leading-none">{pass.daysRemaining}</p>
            <p className="mt-1 text-[11px] text-white/80">
              {pass.daysRemaining === 1 ? 'day left' : 'days left'}
            </p>
          </div>
        </div>

        <div className="relative mt-5">
          <div className="h-2 overflow-hidden rounded-full bg-black/15">
            <div
              className="h-full rounded-full bg-white transition-all duration-500"
              style={{ width: `${Math.max(4, progress)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-white/80">
            <span>
              {deferredUntil ? 'Starts' : 'Started'}{' '}
              {formatAccessPassDate(deferredUntil ?? pass.startsAt)}
            </span>
            <span>
              {deferredUntil ? 'Full duration preserved' : `${progress}% remaining`}
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900">
            <Sparkles className="h-4 w-4 text-orange-600" />
            What is included
          </h3>
          {pass.features?.length ? (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {pass.features.map((feature) => (
                <li
                  key={feature}
                  className="flex items-start gap-2 text-sm text-gray-600"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-gray-500">
              This pass unlocks the limits and features listed below.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900">
            <Ticket className="h-4 w-4 text-orange-600" />
            Your limits
          </h3>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
            {quotaRows.map((row) => (
              <div key={row.label} className="min-w-0">
                <dt className="truncate text-[11px] font-medium text-gray-500">
                  {row.label}
                </dt>
                <dd className="text-sm font-bold text-gray-900">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {pass.disabledNavIds?.length ? (
        <div className="border-t border-amber-100 bg-amber-50/70 px-5 py-3 text-xs text-amber-800 sm:px-7">
          <span className="font-semibold">Note:</span> this pass hides{' '}
          {pass.disabledNavIds.length} dashboard menu item
          {pass.disabledNavIds.length === 1 ? '' : 's'}.
        </div>
      ) : null}

      <div className="flex flex-col gap-2 border-t border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <Clock3 className="h-4 w-4 text-orange-500" />
          Access stops automatically at the expiry date.
        </div>
        <Button asChild variant="outline" className="h-11 w-full sm:w-auto">
          <Link href="/dashboard/access-passes/redeem">
            <KeyRound className="h-4 w-4" />
            Redeem a code
          </Link>
        </Button>
      </div>
    </section>
  );
}

function OtherActivePasses({ passes }: { passes: AccessPassView[] }) {
  if (!passes.length) return null;
  return (
    <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-gray-900">
          Other active passes
        </h3>
        <Badge variant="secondary">{passes.length}</Badge>
      </div>
      <div className="mt-3 divide-y divide-gray-100">
        {passes.map((pass) => (
          <div
            key={pass.id}
            className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-gray-900">
                {pass.planName}
              </p>
              <p className="text-[11px] text-gray-500">
                Expires {formatAccessPassDate(pass.expiresAt)} ·{' '}
                {pass.source === 'code'
                  ? 'Redeemed'
                  : pass.source === 'admin'
                    ? 'Granted'
                    : pass.source === 'central'
                      ? 'Bought via MCOM Central'
                      : 'Purchased'}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-black text-orange-700">
                {pass.daysRemaining}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                days
              </p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-gray-500">
        The latest-expiring pass supplies the active limits. Other passes stay
        ready and take over when it ends.
      </p>
    </section>
  );
}

function YourCodes({ codes }: { codes: AccessPassCodeItem[] }) {
  if (!codes.length) return null;
  return (
    <section
      id="your-codes"
      className="mt-4 scroll-mt-6 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Your codes</h3>
          <p className="text-[11px] text-gray-500">
            Redeem whenever you are ready. Codes stay valid until used.
          </p>
        </div>
        <Badge variant="secondary">{codes.length}</Badge>
      </div>
      <div className="mt-3 space-y-2">
        {codes.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-gray-100 bg-gray-50/70 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-gray-500">
                  {item.planName ?? 'Access pass'}
                  {item.durationDays ? ` · ${item.durationDays} days` : ''}
                </p>
                <p className="mt-0.5 break-all font-mono text-base font-bold tracking-[0.12em] text-gray-900">
                  {item.code}
                </p>
                {item.expiresAt ? (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Redeem by {formatAccessPassDate(item.expiresAt)}
                  </p>
                ) : null}
              </div>
              <div className="flex w-full gap-2 sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => copyText(item.code, 'Code copied')}
                  className="h-11 flex-1 sm:flex-none"
                >
                  <Copy className="h-4 w-4" />
                  Copy
                </Button>
                <Button
                  asChild
                  className="h-11 flex-1 bg-orange-700 text-white hover:bg-orange-800 sm:flex-none"
                >
                  <Link
                    href={`/dashboard/access-passes/redeem?code=${encodeURIComponent(
                      item.code,
                    )}`}
                  >
                    Redeem now
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function PlanChoiceDialog({
  plan,
  planExpiresAt,
  existingPassExpiry,
  open,
  onOpenChange,
  onChoose,
}: {
  plan: AccessPassPlan | null;
  planExpiresAt?: string | null;
  existingPassExpiry?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChoose: (mode: AccessPassFulfilmentMode) => void;
}) {
  const now = new Date();
  const planEnd = planExpiresAt ? new Date(planExpiresAt) : null;
  const existingEnd = existingPassExpiry
    ? new Date(existingPassExpiry)
    : null;
  const immediateBase =
    existingEnd && existingEnd.getTime() > now.getTime() ? existingEnd : now;
  const immediateExpiry = plan ? addDays(immediateBase, plan.durationDays) : null;
  const afterPlanBase =
    planEnd && existingEnd
      ? new Date(
          Math.max(planEnd.getTime(), existingEnd.getTime()),
        )
      : planEnd ?? existingEnd;
  const afterPlanExpiry =
    afterPlanBase && plan ? addDays(afterPlanBase, plan.durationDays) : null;
  const immediateCovers =
    !planEnd ||
    Boolean(
      immediateExpiry && immediateExpiry.getTime() > planEnd.getTime(),
    );
  const existingCoversPlan = Boolean(
    existingEnd &&
      planEnd &&
      existingEnd.getTime() >= planEnd.getTime(),
  );
  const recommended: AccessPassFulfilmentMode = immediateCovers
    ? 'immediate'
    : 'after_plan';
  const [selected, setSelected] =
    useState<AccessPassFulfilmentMode>(recommended);

  useEffect(() => {
    if (open) setSelected(recommended);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan?.id, recommended]);

  if (!plan) return null;

  const options: Array<{
    id: AccessPassFulfilmentMode;
    title: string;
    subtitle: string;
    note: string;
    icon: typeof Zap;
    warning?: boolean;
  }> = [
    {
      id: 'immediate',
      title: 'Activate immediately',
      subtitle: immediateExpiry
        ? `Pass expires ${formatAccessPassDate(immediateExpiry)}`
        : 'Pass starts now',
      note: existingCoversPlan
        ? `Your current pass already runs past your plan end. This extends it to ${formatAccessPassDate(
            immediateExpiry,
          )}.`
        : immediateCovers
          ? planEnd
            ? `On standby now. It will cover you from ${formatAccessPassDate(
                planEnd,
              )} to ${formatAccessPassDate(immediateExpiry)}.`
            : `Starts now and expires ${formatAccessPassDate(immediateExpiry)}.`
          : `This pass would expire ${formatAccessPassDate(
              immediateExpiry,
            )}, before your plan ends on ${formatAccessPassDate(
              planEnd,
            )}. It may never be used.`,
      icon: Zap,
      warning: !immediateCovers,
    },
    {
      id: 'after_plan',
      title: 'Start after my plan ends',
      subtitle: afterPlanExpiry
        ? `Pass expires ${formatAccessPassDate(afterPlanExpiry)}`
        : 'Starts after your plan',
      note:
        existingEnd && planEnd && existingEnd.getTime() > planEnd.getTime()
          ? `Your full ${plan.durationDays} days begin after your current pass expires on ${formatAccessPassDate(
              existingEnd,
            )}.`
          : planEnd
            ? `Your full ${plan.durationDays} days begin when your plan ends on ${formatAccessPassDate(
                planEnd,
              )}.`
            : 'Your full duration will begin when your plan ends.',
      icon: CalendarClock,
    },
    {
      id: 'code',
      title: 'Send me a code',
      subtitle: 'Redeem whenever you like',
      note: 'No pass is activated now. We will email a single-use code, and it will also appear on this page.',
      icon: Mail,
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[92vh] overflow-y-auto p-0 sm:max-w-lg"
      >
        <div className="relative border-b bg-gradient-to-br from-orange-50 to-white p-5 pr-16">
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Close purchase options"
              className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"
            >
              <X className="h-5 w-5" />
            </button>
          </DialogClose>
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-gray-900">
              Your plan is active
            </DialogTitle>
            <DialogDescription>
              {plan.name} · {plan.durationDays} days ·{' '}
              {formatAccessPassPrice(plan)}
            </DialogDescription>
          </DialogHeader>
          <p className="mt-3 text-sm leading-relaxed text-gray-600">
            Choose how this pass should start. Your current plan ends on{' '}
            <span className="font-semibold text-gray-900">
              {formatAccessPassDate(planEnd)}
            </span>
            .
          </p>
        </div>

        <div className="space-y-3 p-5">
          {options
            .filter(
              (option) =>
                option.id !== 'after_plan' || !existingCoversPlan,
            )
            .map((option) => {
            const Icon = option.icon;
            const isSelected = selected === option.id;
            const isRecommended = recommended === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelected(option.id)}
                className={[
                  'w-full rounded-2xl border p-4 text-left transition',
                  isSelected
                    ? 'border-orange-500 bg-orange-50/70 ring-2 ring-orange-200'
                    : 'border-gray-200 bg-white hover:border-orange-200 hover:bg-orange-50/30',
                ].join(' ')}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={[
                      'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                      isSelected
                        ? 'bg-orange-700 text-white'
                        : 'bg-gray-100 text-gray-600',
                    ].join(' ')}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-gray-900">
                        {option.title}
                      </span>
                      {isRecommended ? (
                        <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                          Recommended
                        </Badge>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-xs font-medium text-gray-500">
                      {option.subtitle}
                    </span>
                    <span
                      className={[
                        'mt-2 block text-xs leading-relaxed',
                        option.warning ? 'text-amber-700' : 'text-gray-500',
                      ].join(' ')}
                    >
                      {option.note}
                    </span>
                  </span>
                  <span
                    className={[
                      'mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                      isSelected
                        ? 'border-orange-600 bg-orange-600 text-white'
                        : 'border-gray-300 bg-white',
                    ].join(' ')}
                  >
                    {isSelected ? <Check className="h-3.5 w-3.5" /> : null}
                  </span>
                </div>
              </button>
            );
          })}

          <Button
            onClick={() => onChoose(selected)}
            className="h-12 w-full bg-orange-700 text-base font-bold text-white hover:bg-orange-800"
          >
            {selected === 'code'
              ? Number(plan.price) <= 0
                ? 'Get free code'
                : 'Continue to payment'
              : Number(plan.price) <= 0
                ? 'Continue'
                : 'Continue to payment'}
            <ArrowRight className="h-4 w-4" />
          </Button>
          <p className="text-center text-[11px] leading-relaxed text-gray-500">
            Your plan stays active. Access passes only supply limits and
            features when no plan is active.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CodeIssuedDialog({
  code,
  open,
  onOpenChange,
}: {
  code: AccessPassCodeItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!code) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[92vh] overflow-y-auto p-0 sm:max-w-md"
      >
        <div className="relative bg-gradient-to-br from-emerald-500 to-teal-500 p-6 pr-16 text-white">
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Close code"
              className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-white/90 transition hover:bg-white/15"
            >
              <X className="h-5 w-5" />
            </button>
          </DialogClose>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
            <Mail className="h-6 w-6" />
          </div>
          <DialogHeader>
            <DialogTitle className="mt-3 text-xl font-black text-white">
              Your code is ready
            </DialogTitle>
            <DialogDescription className="text-white/90">
              {code.planName ?? 'Access pass'}
              {code.durationDays ? ` · ${code.durationDays} days` : ''}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-2xl border-2 border-dashed border-orange-300 bg-orange-50 p-4 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-orange-700">
              Access pass code
            </p>
            <p className="mt-2 break-all font-mono text-xl font-black tracking-[0.16em] text-gray-900">
              {code.code}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => copyText(code.code, 'Code copied')}
              className="mt-3 h-11 w-full border-orange-200 bg-white text-orange-800 hover:bg-orange-50"
            >
              <Copy className="h-4 w-4" />
              Copy code
            </Button>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />
            <span>
              We have emailed this code to you. No pass has been activated yet —
              redeem it whenever you are ready.
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              asChild
              onClick={() => onOpenChange(false)}
              className="h-11 flex-1 bg-orange-700 text-white hover:bg-orange-800"
            >
              <Link
                href={`/dashboard/access-passes/redeem?code=${encodeURIComponent(
                  code.code,
                )}`}
              >
                Redeem now
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-11 flex-1"
            >
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EmptyPass({ onOpenStore }: { onOpenStore?: () => void }) {
  return (
    <section className="rounded-3xl border border-dashed border-orange-200 bg-gradient-to-br from-orange-50 via-white to-amber-50 p-6 text-center shadow-sm sm:p-10">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
        <Ticket className="h-8 w-8" />
      </div>
      <h2 className="mt-4 text-xl font-black tracking-tight text-gray-900 sm:text-2xl">
        No active access pass
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-600">
        A pass unlocks a bundle of listing limits, tools and features for a
        fixed number of days. Buy one below or redeem a code you have received.
      </p>
      <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
        <Button
          onClick={onOpenStore}
          className="h-11 bg-orange-700 text-white hover:bg-orange-800"
        >
          Browse passes
          <ArrowRight className="h-4 w-4" />
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link href="/dashboard/access-passes/redeem">
            <KeyRound className="h-4 w-4" />
            Redeem a code
          </Link>
        </Button>
      </div>
    </section>
  );
}

function PlanCard({
  plan,
  activePlanIds,
  busy,
  disabled,
  onSelect,
}: {
  plan: AccessPassPlan;
  activePlanIds?: Set<string>;
  busy: boolean;
  disabled?: boolean;
  onSelect: (plan: AccessPassPlan) => void;
}) {
  const highlights = getPlanHighlights(plan);
  const isFree = Number(plan.price) <= 0;
  const isCurrent = Boolean(activePlanIds?.has(plan.id));
  const visibleFeatures = (plan.features ?? []).slice(0, 4);
  const featureKeys = new Set(
    visibleFeatures.map((feature) => feature.trim().toLowerCase()),
  );
  const extraHighlights = highlights.filter(
    (highlight) => !featureKeys.has(highlight.trim().toLowerCase()),
  );

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md">
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 bg-gradient-to-br from-white to-orange-50/40 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-lg font-black text-gray-900">
              {plan.name}
            </h3>
            {isCurrent ? (
              <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                Current
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-gray-500">
            <CalendarDays className="h-3.5 w-3.5" />
            {plan.durationDays} days of access
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xl font-black text-gray-900">
            {formatAccessPassPrice(plan)}
          </p>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
            one-off
          </p>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        {plan.description ? (
          <p className="mb-3 line-clamp-2 text-sm text-gray-600">
            {plan.description}
          </p>
        ) : null}

        {visibleFeatures.length ? (
          <ul className="mb-3 space-y-1.5">
            {visibleFeatures.map((feature) => (
              <li
                key={feature}
                className="flex items-start gap-2 text-sm text-gray-700"
              >
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {extraHighlights.length ? (
          <div className="mb-4 flex flex-wrap gap-1.5">
            {extraHighlights.slice(0, 6).map((highlight) => (
              <span
                key={highlight}
                className="rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700"
              >
                {highlight}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-auto">
          <Button
            onClick={() => onSelect(plan)}
            disabled={busy || disabled || isCurrent}
            className="h-11 w-full bg-orange-700 text-white hover:bg-orange-800"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Please wait…
              </>
            ) : isCurrent ? (
              <>
                <Sparkles className="h-4 w-4" />
                Active pass
              </>
            ) : isFree ? (
              <>
                <Gift className="h-4 w-4" />
                Get free pass
              </>
            ) : (
              <>
                <CreditCard className="h-4 w-4" />
                Buy pass
              </>
            )}
          </Button>
          <p className="mt-2 text-center text-[11px] text-gray-500">
            {isCurrent
              ? 'This pass is already active on your account.'
              : isFree
                ? 'Free passes are activated instantly.'
                : 'Secure checkout via MCOM Pay.'}
          </p>
        </div>
      </div>
    </article>
  );
}

function CheckoutDialog({
  plan,
  isCurrent,
  hasActivePlan,
  fulfilmentMode = 'immediate',
  open,
  onOpenChange,
  onSuccess,
  onCodeIssued,
}: {
  plan: AccessPassPlan | null;
  isCurrent?: boolean;
  hasActivePlan?: boolean;
  fulfilmentMode?: AccessPassFulfilmentMode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  onCodeIssued: (code: AccessPassCodeItem) => void;
}) {
  const [provider, setProvider] = useState<AccessPassProvider>('mcom_wallet');
  const [session, setSession] = useState<InitiatePurchaseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const startingRef = useRef(false);
  const finishingRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const initiate = useInitiateAccessPassPurchase();
  const confirm = useConfirmAccessPassPurchase();

  useEffect(() => {
    if (open) {
      setProvider('mcom_wallet');
      setSession(null);
      setError(null);
      setStarting(false);
      setFinishing(false);
      startingRef.current = false;
      finishingRef.current = false;
      idempotencyKeyRef.current = null;
    }
  }, [open, plan?.id]);

  if (!plan) return null;

  const start = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    setError(null);
    try {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current =
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? `${plan.id}-${crypto.randomUUID()}`
            : `${plan.id}-${Date.now()}`;
      }
      const idempotencyKey = idempotencyKeyRef.current;
      const result = await initiate.mutateAsync({
        planId: plan.id,
        provider,
        fulfilmentMode,
        idempotencyKey,
        returnUrl: `${window.location.origin}/dashboard/access-passes?paypal=return`,
        cancelUrl: `${window.location.origin}/dashboard/access-passes`,
      });

      if (result.status === 'code_issued' && result.code) {
        onOpenChange(false);
        onCodeIssued(result.code);
        return;
      }

      if (result.status === 'granted') {
        toast.success(
          hasActivePlan
            ? 'Pass added. It will take over when your plan ends.'
            : 'Your access pass is active.',
          ACCESS_PASS_TOAST,
        );
        onOpenChange(false);
        onSuccess();
        return;
      }

      setSession(result);
      if (typeof window !== 'undefined' && result.checkout?.id) {
        window.localStorage.setItem(
          RETURN_STORAGE_KEY,
          JSON.stringify({
            checkoutId: result.checkout.id,
            provider,
            planName: plan.name,
          }),
        );
      }
    } catch (err) {
      const message = getAccessPassErrorMessage(err);
      setError(message);
      toast.error(message, ACCESS_PASS_TOAST);
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  };

  const finish = async (input: {
    providerRef?: string;
    holdId?: string;
  }) => {
    if (!session?.checkout?.id || finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    setError(null);
    try {
      const result = await confirm.mutateAsync({
        checkoutId: session.checkout.id,
        ...input,
      });
      window.localStorage.removeItem(RETURN_STORAGE_KEY);

      if (result.status === 'code_issued') {
        onOpenChange(false);
        onCodeIssued(result.code);
        onSuccess();
        return;
      }

      toast.success(
        fulfilmentMode === 'after_plan'
          ? 'Pass added. It will start after your plan ends.'
          : hasActivePlan
            ? 'Pass added. It will take over when your plan ends.'
            : 'Access pass activated. Your new limits are live.',
        ACCESS_PASS_TOAST,
      );
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      const message = getAccessPassErrorMessage(err);
      setError(message);
      toast.error(message, ACCESS_PASS_TOAST);
    } finally {
      finishingRef.current = false;
      setFinishing(false);
    }
  };

  const providerOptions: Array<{
    id: AccessPassProvider;
    label: string;
    hint: string;
    icon: typeof CreditCard;
  }> = [
    {
      id: 'mcom_wallet',
      label: 'MCOM Wallet',
      hint: 'Instant, no card details',
      icon: Wallet,
    },
    {
      id: 'stripe',
      label: 'Card',
      hint: 'Visa, Mastercard, Amex',
      icon: CreditCard,
    },
    {
      id: 'paypal',
      label: 'PayPal',
      hint: 'Pay with your PayPal account',
      icon: LockKeyhole,
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[92vh] overflow-y-auto p-0 sm:max-w-lg"
      >
        <div className="relative border-b bg-gradient-to-br from-orange-50 to-white p-5 pr-16">
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Close checkout"
              className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"
            >
              <X className="h-5 w-5" />
            </button>
          </DialogClose>
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-gray-900">
              {fulfilmentMode === 'code'
                ? 'Buy a pass code'
                : isCurrent
                  ? 'Extend access pass'
                  : Number(plan.price) <= 0
                    ? 'Activate free pass'
                    : 'Buy access pass'}
            </DialogTitle>
            <DialogDescription>
              {plan.name} · {plan.durationDays} days ·{' '}
              {formatAccessPassPrice(plan)}
              {fulfilmentMode === 'after_plan'
                ? ' · starts after your plan ends'
                : fulfilmentMode === 'code'
                  ? ' · redeem later'
                  : ''}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-4 p-5">
          {fulfilmentMode === 'code' ? (
            <div className="flex items-start gap-2 rounded-xl border border-orange-100 bg-orange-50 p-3 text-xs leading-relaxed text-orange-800">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
              <span>
                No pass is activated now. After payment we will email a
                single-use code and show it here so you can redeem it later.
              </span>
            </div>
          ) : fulfilmentMode === 'after_plan' ? (
            <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-relaxed text-blue-800">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>
                Your full duration will begin when your current plan ends. The
                pass is granted now and stays on standby until then.
              </span>
            </div>
          ) : hasActivePlan ? (
            <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-relaxed text-blue-800">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>
                Your plan is currently active. This pass will be stored and take
                over when your plan ends.
              </span>
            </div>
          ) : null}

          {!session ? (
            <>
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
                  Choose payment method
                </p>
                <div className="grid gap-2">
                  {providerOptions.map((option) => {
                    const Icon = option.icon;
                    const selected = provider === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setProvider(option.id)}
                        className={[
                          'flex items-center gap-3 rounded-xl border p-3 text-left transition',
                          selected
                            ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-200'
                            : 'border-gray-200 bg-white hover:border-orange-200 hover:bg-orange-50/40',
                        ].join(' ')}
                      >
                        <span
                          className={[
                            'flex h-10 w-10 items-center justify-center rounded-lg',
                            selected
                              ? 'bg-orange-700 text-white'
                              : 'bg-gray-100 text-gray-600',
                          ].join(' ')}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-gray-900">
                            {option.label}
                          </span>
                          <span className="block text-xs text-gray-500">
                            {option.hint}
                          </span>
                        </span>
                        {selected ? (
                          <CheckCircle2 className="h-5 w-5 text-orange-600" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {error ? (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              <Button
                onClick={start}
                disabled={starting}
                className="h-11 w-full bg-orange-700 text-white hover:bg-orange-800"
              >
                {starting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing checkout…
                  </>
                ) : (
                  <>
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
              <p className="text-center text-[11px] leading-relaxed text-gray-500">
                Payments are processed securely by MCOM Pay. The pass is granted
                only after payment is confirmed.
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600">
                <span className="font-semibold">Paying with</span>
                <span className="font-bold text-gray-900">
                  {provider === 'mcom_wallet'
                    ? 'MCOM Wallet'
                    : provider === 'paypal'
                      ? 'PayPal'
                      : 'Card'}
                </span>
              </div>

              {error ? (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              {provider === 'stripe' && session.clientSecret ? (
                <StripeCheckoutForm
                  clientSecret={session.clientSecret}
                  paymentIntentId={session.providerRef ?? undefined}
                  disabled={finishing}
                  payLabel={`Pay ${formatAccessPassPrice(plan)}`}
                  onPaymentSuccess={(transactionId) =>
                    finish({ providerRef: transactionId })
                  }
                />
              ) : null}

              {provider === 'paypal' ? (
                <PayPalCheckoutButton
                  orderID={session.orderId}
                  approvalUrl={session.approvalUrl}
                  disabled={finishing}
                  onPaymentSuccess={(transactionId) =>
                    finish({ providerRef: transactionId })
                  }
                />
              ) : null}

              {provider === 'mcom_wallet' ? (
                <div className="space-y-3 rounded-xl border border-orange-100 bg-orange-50/60 p-4">
                  <p className="text-sm font-semibold text-gray-900">
                    Pay {formatAccessPassPrice(plan)} from your MCOM Wallet
                  </p>
                  <p className="text-xs text-gray-600">
                    A hold has been reserved. Confirming debits your wallet and
                    activates the pass instantly.
                  </p>
                  <Button
                    onClick={() => finish({ holdId: session.holdId })}
                    disabled={finishing || !session.holdId}
                    className="h-11 w-full bg-orange-700 text-white hover:bg-orange-800"
                  >
                    {finishing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Activating…
                      </>
                    ) : (
                      <>
                        <Wallet className="h-4 w-4" />
                        Pay with MCOM Wallet
                      </>
                    )}
                  </Button>
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  setSession(null);
                  setError(null);
                  idempotencyKeyRef.current = null;
                }}
                className="w-full text-center text-xs font-semibold text-gray-500 hover:text-gray-700"
              >
                Choose a different payment method
              </button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AccessPassesPage() {
  const { data: me, isLoading: isLoadingMe, refetch: refetchMe } =
    useGetMyAccessPass();
  const { data: plans, isLoading: isLoadingPlans } =
    useGetAccessPassPlans('purchase');
  const { data: membership } = useGetMyMembership();
  const {
    data: myCodes,
    refetch: refetchCodes,
  } = useGetMyAccessPassCodes();
  const initiate = useInitiateAccessPassPurchase();
  const confirm = useConfirmAccessPassPurchase();
  const queryClient = useQueryClient();
  const [freeBusyId, setFreeBusyId] = useState<string | null>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<AccessPassPlan | null>(null);
  const [choicePlan, setChoicePlan] = useState<AccessPassPlan | null>(null);
  const [checkoutMode, setCheckoutMode] =
    useState<AccessPassFulfilmentMode>('immediate');
  const [issuedCode, setIssuedCode] = useState<AccessPassCodeItem | null>(null);
  const handledReturn = useRef(false);
  const freeBusyRef = useRef(false);
  const storeRef = useRef<HTMLDivElement | null>(null);

  const activePass = me?.pass ?? null;
  const planList = useMemo(() => plans ?? [], [plans]);
  const activePlanIds = useMemo(
    () =>
      new Set(
        (me?.passes ?? [])
          .map((pass) => pass.planId)
          .filter((id): id is string => Boolean(id)),
      ),
    [me?.passes],
  );
  const hasActivePlan = Boolean(
    membership?.isActive &&
      membership?.accessType !== 'DIRECT_PACKAGE' &&
      (!membership.expiresAt ||
        new Date(membership.expiresAt).getTime() > Date.now()),
  );

  const scrollToTop = () => {
    if (typeof document === 'undefined') return;
    document
      .getElementById('access-pass-page-top')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Finish a redirected Stripe/PayPal payment when the browser comes back.
  useEffect(() => {
    if (handledReturn.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const isPaypalReturn = params.get('paypal') === 'return';
    const isStripeReturn = params.get('stripe_redirect') === '1';
    if (!isPaypalReturn && !isStripeReturn) return;

    handledReturn.current = true;
    const raw = window.localStorage.getItem(RETURN_STORAGE_KEY);
    if (!raw) return;

    let stored: { checkoutId?: string } = {};
    try {
      stored = JSON.parse(raw);
    } catch {
      window.localStorage.removeItem(RETURN_STORAGE_KEY);
      return;
    }
    if (!stored.checkoutId) return;

    const providerRef = isPaypalReturn
      ? params.get('token') ?? undefined
      : params.get('payment_intent') ?? undefined;

    if (!providerRef) return;

    toast.loading('Confirming your payment…', {
      ...ACCESS_PASS_TOAST,
      id: 'access-pass-confirm',
    });
    confirm
      .mutateAsync({ checkoutId: stored.checkoutId, providerRef })
      .then((result) => {
        window.localStorage.removeItem(RETURN_STORAGE_KEY);
        if (result.status === 'code_issued') {
          setIssuedCode(result.code);
          refetchCodes();
          toast.success('Your code is ready.', {
            ...ACCESS_PASS_TOAST,
            id: 'access-pass-confirm',
          });
        } else {
          toast.success('Access pass activated.', {
            ...ACCESS_PASS_TOAST,
            id: 'access-pass-confirm',
          });
        }
        refetchMe();
      })
      .catch((err) => {
        toast.error(getAccessPassErrorMessage(err), {
          ...ACCESS_PASS_TOAST,
          id: 'access-pass-confirm',
        });
      })
      .finally(() => {
        const clean = new URL(window.location.href);
        clean.searchParams.delete('paypal');
        clean.searchParams.delete('token');
        clean.searchParams.delete('PayerID');
        clean.searchParams.delete('stripe_redirect');
        clean.searchParams.delete('payment_intent');
        clean.searchParams.delete('payment_intent_client_secret');
        clean.searchParams.delete('redirect_status');
        window.history.replaceState({}, '', clean.toString());
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runFreeMode = async (
    plan: AccessPassPlan,
    mode: AccessPassFulfilmentMode,
  ) => {
    if (freeBusyRef.current) return;
    freeBusyRef.current = true;
    setFreeBusyId(plan.id);
    try {
      const result = await initiate.mutateAsync({
        planId: plan.id,
        provider: 'stripe',
        fulfilmentMode: mode,
        idempotencyKey:
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? `${plan.id}-${mode}-${crypto.randomUUID()}`
            : `${plan.id}-${mode}-${Date.now()}`,
      });

      if (result.status === 'code_issued' && result.code) {
        setIssuedCode(result.code);
        refetchCodes();
        toast.success('Your code is ready.', ACCESS_PASS_TOAST);
      } else if (result.status === 'granted') {
        toast.success(
          mode === 'after_plan'
            ? `${plan.name} added. It will start after your plan ends.`
            : hasActivePlan
              ? `${plan.name} added. It will take over when your plan ends.`
              : `${plan.name} is now active.`,
          ACCESS_PASS_TOAST,
        );
      }
      await queryClient.invalidateQueries({ queryKey: ACCESS_PASS_ME_KEY });
      await refetchMe();
      scrollToTop();
    } catch (err) {
      toast.error(getAccessPassErrorMessage(err), ACCESS_PASS_TOAST);
    } finally {
      freeBusyRef.current = false;
      setFreeBusyId(null);
    }
  };

  const handleSelectPlan = async (plan: AccessPassPlan) => {
    if (activePlanIds.has(plan.id)) {
      toast.info(
        'This pass is already active on your account. Choose a different pass.',
        ACCESS_PASS_TOAST,
      );
      return;
    }

    if (hasActivePlan) {
      setChoicePlan(plan);
      return;
    }

    if (Number(plan.price) <= 0) {
      await runFreeMode(plan, 'immediate');
      return;
    }
    setCheckoutMode('immediate');
    setCheckoutPlan(plan);
  };

  const handleChooseMode = async (mode: AccessPassFulfilmentMode) => {
    const plan = choicePlan;
    if (!plan) return;
    setChoicePlan(null);

    if (Number(plan.price) <= 0) {
      await runFreeMode(plan, mode);
      return;
    }
    setCheckoutMode(mode);
    setCheckoutPlan(plan);
  };

  const handleCodeIssued = (code: AccessPassCodeItem) => {
    setIssuedCode(code);
    refetchCodes();
    queryClient.invalidateQueries({ queryKey: ACCESS_PASS_CODES_KEY });
    scrollToTop();
  };

  const isLoading = isLoadingMe || isLoadingPlans;

  return (
    <div
      id="access-pass-page-top"
      className="mx-auto w-full max-w-7xl scroll-mt-6 px-4 pb-24 sm:px-6 md:pb-12 lg:px-8"
    >
      <div className="flex flex-col gap-4 border-b border-gray-200 py-5 sm:py-7 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <Ticket className="h-5 w-5" />
            </span>
            <h1 className="text-2xl font-black tracking-tight text-gray-900 sm:text-3xl">
              Access Passes
            </h1>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-gray-600 sm:text-base">
            Prepaid bundles of limits, tools and features for a fixed number of
            days. No subscription, no auto-renewal.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild variant="outline" className="h-11 w-full sm:w-auto">
            <Link href="/dashboard/access-passes/redeem">
              <KeyRound className="h-4 w-4" />
              Redeem code
            </Link>
          </Button>
          <Button
            onClick={() =>
              storeRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              })
            }
            className="h-11 w-full bg-orange-700 text-white hover:bg-orange-800 sm:w-auto"
          >
            Browse passes
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {hasActivePlan ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/70 p-3.5 text-sm text-blue-800 sm:items-center">
          <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 sm:mt-0" />
          <p>
            <span className="font-bold">Your plan is active.</span>{' '}
            {activePass
              ? 'Your pass is saved and will take over when the plan ends.'
              : 'Access passes are a fallback entitlement and only take over when no plan is active.'}
          </p>
        </div>
      ) : null}

      {isLoading ? (
        <div className="mt-6 space-y-4">
          <div className="h-64 animate-pulse rounded-3xl bg-gray-100" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-72 animate-pulse rounded-2xl bg-gray-100"
              />
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6">
            {activePass ? (
              <>
                <PassSummary
                  pass={activePass}
                  hasActivePlan={hasActivePlan}
                />
                <OtherActivePasses
                  passes={(me?.passes ?? []).filter(
                    (pass) => pass.id !== activePass.id,
                  )}
                />
              </>
            ) : (
              <EmptyPass
                onOpenStore={() =>
                  storeRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                  })
                }
              />
            )}
          </div>

          <YourCodes codes={myCodes ?? []} />

          <div ref={storeRef} className="scroll-mt-20 pt-8">
            <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-lg font-black tracking-tight text-gray-900 sm:text-xl">
                  Available passes
                </h2>
                <p className="text-sm text-gray-500">
                  A pass you already hold can&apos;t be bought again while it is
                  active. Buying a different pass adds it alongside.
                </p>
              </div>
              <Badge variant="secondary" className="w-fit">
                {planList.length} plan{planList.length === 1 ? '' : 's'}
              </Badge>
            </div>

            {planList.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {planList.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    activePlanIds={activePlanIds}
                    busy={freeBusyId === plan.id}
                    disabled={Boolean(freeBusyId)}
                    onSelect={handleSelectPlan}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-8 text-center text-sm text-gray-500">
                No access passes are on sale right now. Check back soon or redeem
                a code you already have.
              </div>
            )}
          </div>

          <section className="mt-10 grid gap-3 sm:grid-cols-3">
            {[
              {
                icon: Ticket,
                title: 'Pick a pass',
                text: 'One price, one duration, one clear bundle.',
              },
              {
                icon: CreditCard,
                title: 'Pay once',
                text: 'No recurring billing. Extend only when you choose.',
              },
              {
                icon: Clock3,
                title: 'Use it straight away',
                text: 'Limits and features activate the moment payment clears.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-gray-200 bg-white p-4"
                >
                  <Icon className="h-5 w-5 text-orange-600" />
                  <p className="mt-2 text-sm font-bold text-gray-900">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-gray-500">
                    {item.text}
                  </p>
                </div>
              );
            })}
          </section>
        </>
      )}

      <PlanChoiceDialog
        plan={choicePlan}
        planExpiresAt={membership?.expiresAt}
        existingPassExpiry={
          choicePlan
            ? (me?.passes ?? [])
                .filter((pass) => pass.planId === choicePlan.id)
                .sort(
                  (a, b) =>
                    new Date(b.expiresAt).getTime() -
                    new Date(a.expiresAt).getTime(),
                )[0]?.expiresAt ?? null
            : null
        }
        open={Boolean(choicePlan)}
        onOpenChange={(open) => {
          if (!open) setChoicePlan(null);
        }}
        onChoose={handleChooseMode}
      />

      <CodeIssuedDialog
        code={issuedCode}
        open={Boolean(issuedCode)}
        onOpenChange={(open) => {
          if (!open) {
            setIssuedCode(null);
            if (typeof document !== 'undefined') {
              document
                .getElementById('your-codes')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }
        }}
      />

      <CheckoutDialog
        plan={checkoutPlan}
        isCurrent={Boolean(
          checkoutPlan && activePlanIds.has(checkoutPlan.id),
        )}
        fulfilmentMode={checkoutMode}
        open={Boolean(checkoutPlan)}
        onOpenChange={(open) => {
          if (!open) {
            setCheckoutPlan(null);
            setCheckoutMode('immediate');
          }
        }}
        hasActivePlan={hasActivePlan}
        onCodeIssued={handleCodeIssued}
        onSuccess={() => {
          refetchMe();
          refetchCodes();
          queryClient.invalidateQueries({ queryKey: ACCESS_PASS_ME_KEY });
          queryClient.invalidateQueries({ queryKey: ACCESS_PASS_CODES_KEY });
          scrollToTop();
        }}
      />
    </div>
  );
}
