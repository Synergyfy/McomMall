'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Ticket,
  Users,
  Wallet,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  useGetAccessPassGrants,
  useGetAccessPassStats,
} from '@/service/access-passes/hook';
import type {
  AccessPassGrant,
  AccessPassGrantStatus,
  AccessPassSource,
} from '@/service/access-passes/types';
import { useGetAdminSubscriptions } from '@/service/subscriptions/hook';
import type {
  AdminSubscription,
  AdminSubscriptionStatus,
} from '@/service/subscriptions/types';

const PAGE_SIZE = 10;

type Tone = 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo';

const TONES: Record<Tone, { icon: string; bar: string }> = {
  sky: { icon: 'bg-sky-50 text-sky-600', bar: 'bg-sky-500' },
  emerald: { icon: 'bg-emerald-50 text-emerald-600', bar: 'bg-emerald-500' },
  amber: { icon: 'bg-amber-50 text-amber-600', bar: 'bg-amber-500' },
  rose: { icon: 'bg-rose-50 text-rose-600', bar: 'bg-rose-500' },
  indigo: { icon: 'bg-indigo-50 text-indigo-600', bar: 'bg-indigo-500' },
};

const PLAN_STATUS_STYLES: Record<AdminSubscriptionStatus, string> = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  expired: 'border-slate-200 bg-slate-50 text-slate-600',
  cancelled: 'border-rose-200 bg-rose-50 text-rose-700',
  past_due: 'border-amber-200 bg-amber-50 text-amber-700',
};

const GRANT_STATUS_STYLES: Record<AccessPassGrantStatus, string> = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  expired: 'border-slate-200 bg-slate-50 text-slate-600',
  revoked: 'border-rose-200 bg-rose-50 text-rose-700',
};

function useDebouncedValue<T>(value: T, delay = 350) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timeout);
  }, [value, delay]);

  return debounced;
}

function formatMoney(value: number | null | undefined, currency = 'GBP') {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: currency || 'GBP',
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function titleCase(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function StatCard({
  label,
  value,
  helper,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  helper: string;
  icon: LucideIcon;
  tone: Tone;
}) {
  const styles = TONES[tone];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <span className={cn('absolute inset-x-0 top-0 h-1', styles.bar)} />
      <div
        className={cn(
          'flex h-10 w-10 items-center justify-center rounded-xl',
          styles.icon,
        )}
      >
        <Icon className="h-5 w-5" />
      </div>
      <p className="mt-4 text-3xl font-black tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-sm font-semibold text-slate-700">{label}</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-400">{helper}</p>
    </div>
  );
}

function UserCell({
  name,
  email,
  imageUrl,
}: {
  name: string;
  email: string;
  imageUrl?: string | null;
}) {
  return (
    <div className="flex items-center gap-3">
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={name}
          className="h-9 w-9 rounded-full object-cover ring-1 ring-slate-200"
        />
      ) : (
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 ring-1 ring-slate-200">
          {initials(name) || 'U'}
        </div>
      )}
      <div className="min-w-0">
        <p className="truncate font-semibold text-slate-900">{name}</p>
        <p className="truncate text-xs text-slate-500">{email}</p>
      </div>
    </div>
  );
}

function TableShell({
  title,
  count,
  filters,
  children,
}: {
  title: string;
  count: number;
  filters: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-100 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {count} {count === 1 ? 'record' : 'records'}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {filters}
        </div>
      </div>
      {children}
    </div>
  );
}

function TableLoading({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 px-6 py-20 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  );
}

function TableEmpty({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="px-6 py-20 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-sm font-bold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

function Pagination({
  page,
  total,
  limit,
  onPageChange,
}: {
  page: number;
  total: number;
  limit: number;
  onPageChange: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
      <span>
        Showing {start}–{end} of {total}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="rounded-lg"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <span className="px-1 font-semibold text-slate-600">
          {page} / {totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="rounded-lg"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

const PLAN_STATUS_OPTIONS: {
  value: AdminSubscriptionStatus | 'all';
  label: string;
}[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'past_due', label: 'Past due' },
];

const GRANT_STATUS_OPTIONS: {
  value: AccessPassGrantStatus | 'all';
  label: string;
}[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'revoked', label: 'Revoked' },
];

const GRANT_SOURCE_OPTIONS: {
  value: AccessPassSource | 'all';
  label: string;
}[] = [
  { value: 'purchase', label: 'Purchased' },
  { value: 'all', label: 'All sources' },
  { value: 'code', label: 'Code' },
  { value: 'admin', label: 'Admin grant' },
  { value: 'central', label: 'MCOM Central' },
];

export default function SubscriptionsPage() {
  const [planSearch, setPlanSearch] = useState('');
  const [planStatus, setPlanStatus] = useState<
    AdminSubscriptionStatus | 'all'
  >('all');
  const [planPage, setPlanPage] = useState(1);

  const [passSearch, setPassSearch] = useState('');
  const [passStatus, setPassStatus] = useState<AccessPassGrantStatus | 'all'>(
    'all',
  );
  const [passSource, setPassSource] = useState<AccessPassSource | 'all'>(
    'purchase',
  );
  const [passPage, setPassPage] = useState(1);

  const debouncedPlanSearch = useDebouncedValue(planSearch);
  const debouncedPassSearch = useDebouncedValue(passSearch);

  const subscriptions = useGetAdminSubscriptions({
    search: debouncedPlanSearch.trim() || undefined,
    status: planStatus === 'all' ? undefined : planStatus,
    page: planPage,
    limit: PAGE_SIZE,
  });

  const grants = useGetAccessPassGrants({
    search: debouncedPassSearch.trim() || undefined,
    status: passStatus === 'all' ? undefined : passStatus,
    source: passSource === 'all' ? undefined : passSource,
    page: passPage,
    limit: PAGE_SIZE,
  });

  const passStats = useGetAccessPassStats(
    passSource === 'all' ? undefined : passSource,
  );

  const planStats = subscriptions.data?.stats;
  const subscriptionRows = subscriptions.data?.data ?? [];
  const grantRows = grants.data?.data ?? [];
  const grantStats = passStats.data?.grants;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="absolute -right-20 -top-24 h-56 w-56 rounded-full bg-orange-100/70 blur-3xl" />
        <div className="absolute -bottom-24 right-24 h-40 w-40 rounded-full bg-sky-100/60 blur-3xl" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-orange-700 ring-1 ring-orange-200/70">
            <Sparkles className="h-3.5 w-3.5" />
            Revenue &amp; entitlements
          </span>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-900">
            Subscriptions
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">
            See who bought a MCOM Mall plan, which variant they chose, and who
            is currently holding an access pass.
          </p>
        </div>
      </section>

      <Tabs defaultValue="plans" className="gap-5">
        <TabsList className="h-11 w-full justify-start rounded-xl bg-slate-100 p-1 sm:w-fit">
          <TabsTrigger
            value="plans"
            className="h-9 flex-none gap-2 rounded-lg px-4 font-semibold data-[state=active]:text-orange-700"
          >
            <CreditCard className="h-4 w-4" />
            Plan subscriptions
          </TabsTrigger>
          <TabsTrigger
            value="access-passes"
            className="h-9 flex-none gap-2 rounded-lg px-4 font-semibold data-[state=active]:text-orange-700"
          >
            <Ticket className="h-4 w-4" />
            Access passes
          </TabsTrigger>
        </TabsList>

        <TabsContent value="plans" className="mt-0 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Plan subscribers"
              value={planStats?.total ?? 0}
              helper={`${planStats?.active ?? 0} active subscriptions right now`}
              icon={Users}
              tone="sky"
            />
            <StatCard
              label="Active subscriptions"
              value={planStats?.active ?? 0}
              helper={`${planStats?.expiringInSevenDays ?? 0} expire within 7 days`}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              label="Plan revenue"
              value={formatMoney(planStats?.revenue, planStats?.currency)}
              helper="Collected from local MCOM Mall plan purchases"
              icon={Wallet}
              tone="indigo"
            />
            <StatCard
              label="Trials & cancellations"
              value={`${planStats?.trials ?? 0} / ${planStats?.cancelled ?? 0}`}
              helper="Trial subscriptions vs. cancelled auto-renewals"
              icon={RotateCcw}
              tone="amber"
            />
          </div>

          <TableShell
            title="Plan purchases"
            count={subscriptions.data?.total ?? 0}
            filters={
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={planSearch}
                    onChange={(event) => {
                      setPlanSearch(event.target.value);
                      setPlanPage(1);
                    }}
                    placeholder="Search name, email or plan"
                    className="h-10 w-full rounded-xl border-slate-200 bg-white pl-9 sm:w-72"
                  />
                </div>
                <Select
                  value={planStatus}
                  onValueChange={(value) => {
                    setPlanStatus(value as AdminSubscriptionStatus | 'all');
                    setPlanPage(1);
                  }}
                >
                  <SelectTrigger className="h-10 w-full rounded-xl border-slate-200 bg-white sm:w-[170px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PLAN_STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            }
          >
            {subscriptions.isLoading ? (
              <TableLoading label="Loading subscriptions…" />
            ) : subscriptions.isError ? (
              <TableEmpty
                icon={AlertCircle}
                title="Subscriptions could not be loaded"
                description="Please try again in a moment."
              />
            ) : subscriptionRows.length === 0 ? (
              <TableEmpty
                icon={CreditCard}
                title="No plan purchases found"
                description="Local plan purchases will appear here after checkout."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/70">
                      <tr className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                        <th className="px-5 py-3">Customer</th>
                        <th className="px-5 py-3">Plan variant</th>
                        <th className="px-5 py-3">Billing</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Started</th>
                        <th className="px-5 py-3">Expires / renews</th>
                        <th className="px-5 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {subscriptionRows.map((subscription) => (
                        <PlanRow
                          key={subscription.id}
                          subscription={subscription}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={planPage}
                  total={subscriptions.data?.total ?? 0}
                  limit={PAGE_SIZE}
                  onPageChange={setPlanPage}
                />
              </>
            )}
          </TableShell>
        </TabsContent>

        <TabsContent value="access-passes" className="mt-0 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Pass purchases"
              value={grantStats?.total ?? 0}
              helper={`${grantStats?.active ?? 0} passes currently active`}
              icon={Ticket}
              tone="sky"
            />
            <StatCard
              label="Active passes"
              value={grantStats?.active ?? 0}
              helper={`${grantStats?.expiringInSevenDays ?? 0} expire within 7 days`}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              label="Pass revenue"
              value={formatMoney(grantStats?.revenue, grantStats?.currency)}
              helper="Collected from access pass purchases"
              icon={Wallet}
              tone="indigo"
            />
            <StatCard
              label="Expired / revoked"
              value={`${grantStats?.expired ?? 0} / ${grantStats?.revoked ?? 0}`}
              helper="Passes no longer granting access"
              icon={XCircle}
              tone="rose"
            />
          </div>

          <TableShell
            title="Access pass holders"
            count={grants.data?.total ?? 0}
            filters={
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={passSearch}
                    onChange={(event) => {
                      setPassSearch(event.target.value);
                      setPassPage(1);
                    }}
                    placeholder="Search name, email or pass"
                    className="h-10 w-full rounded-xl border-slate-200 bg-white pl-9 sm:w-72"
                  />
                </div>
                <Select
                  value={passStatus}
                  onValueChange={(value) => {
                    setPassStatus(value as AccessPassGrantStatus | 'all');
                    setPassPage(1);
                  }}
                >
                  <SelectTrigger className="h-10 w-full rounded-xl border-slate-200 bg-white sm:w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GRANT_STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={passSource}
                  onValueChange={(value) => {
                    setPassSource(value as AccessPassSource | 'all');
                    setPassPage(1);
                  }}
                >
                  <SelectTrigger className="h-10 w-full rounded-xl border-slate-200 bg-white sm:w-[160px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GRANT_SOURCE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            }
          >
            {grants.isLoading ? (
              <TableLoading label="Loading access passes…" />
            ) : grants.isError ? (
              <TableEmpty
                icon={AlertCircle}
                title="Access passes could not be loaded"
                description="Please try again in a moment."
              />
            ) : grantRows.length === 0 ? (
              <TableEmpty
                icon={Ticket}
                title="No access passes found"
                description="Purchased access passes will appear here."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/70">
                      <tr className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                        <th className="px-5 py-3">Customer</th>
                        <th className="px-5 py-3">Access pass</th>
                        <th className="px-5 py-3">Source</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Valid from</th>
                        <th className="px-5 py-3">Expires</th>
                        <th className="px-5 py-3 text-right">Paid</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {grantRows.map((grant) => (
                        <GrantRow key={grant.id} grant={grant} />
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={passPage}
                  total={grants.data?.total ?? 0}
                  limit={PAGE_SIZE}
                  onPageChange={setPassPage}
                />
              </>
            )}
          </TableShell>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PlanRow({ subscription }: { subscription: AdminSubscription }) {
  const name = subscription.user?.name ?? 'Unknown user';

  return (
    <tr className="align-middle transition-colors hover:bg-slate-50/60">
      <td className="px-5 py-4">
        <UserCell
          name={name}
          email={subscription.user?.email ?? '—'}
          imageUrl={subscription.user?.profilePictureUrl}
        />
      </td>
      <td className="px-5 py-4">
        <div className="flex items-center gap-2">
          <div>
            <p className="font-semibold text-slate-900">
              {subscription.variantLabel ?? subscription.planName ?? 'Plan'}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {subscription.isTrial
                ? 'Trial access'
                : 'Local MCOM Mall purchase'}
            </p>
          </div>
          {subscription.isTrial && (
            <Badge
              variant="outline"
              className="border-indigo-200 bg-indigo-50 text-[10px] font-bold uppercase text-indigo-700"
            >
              Trial
            </Badge>
          )}
        </div>
      </td>
      <td className="px-5 py-4 capitalize text-slate-600">
        {subscription.planType}
      </td>
      <td className="px-5 py-4">
        <Badge
          variant="outline"
          className={cn(
            'font-semibold capitalize',
            PLAN_STATUS_STYLES[subscription.status],
          )}
        >
          {titleCase(subscription.status)}
        </Badge>
      </td>
      <td className="px-5 py-4 text-slate-600">
        {formatDate(subscription.startDate)}
      </td>
      <td className="px-5 py-4">
        <p className="text-slate-700">{formatDate(subscription.expiresAt)}</p>
        {subscription.autoRenew &&
          subscription.status === 'active' &&
          subscription.nextChargeAt && (
            <p className="mt-0.5 text-xs text-slate-400">
              Renews {formatDate(subscription.nextChargeAt)}
            </p>
          )}
      </td>
      <td className="px-5 py-4 text-right font-semibold text-slate-900">
        {subscription.amount == null
          ? '—'
          : formatMoney(subscription.amount, subscription.currency)}
      </td>
    </tr>
  );
}

function GrantRow({ grant }: { grant: AccessPassGrant }) {
  const name =
    [grant.user?.firstName, grant.user?.lastName].filter(Boolean).join(' ') ||
    grant.user?.fullName ||
    'Unknown user';

  return (
    <tr className="align-middle transition-colors hover:bg-slate-50/60">
      <td className="px-5 py-4">
        <UserCell
          name={name}
          email={grant.user?.email ?? '—'}
          imageUrl={grant.user?.profilePictureUrl}
        />
      </td>
      <td className="px-5 py-4">
        <p className="font-semibold text-slate-900">{grant.planName}</p>
        <p className="mt-0.5 text-xs text-slate-500">
          {grant.durationDays} days · {grant.features?.length ?? 0} features
        </p>
      </td>
      <td className="px-5 py-4">
        <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600">
          {titleCase(grant.source)}
        </span>
      </td>
      <td className="px-5 py-4">
        <Badge
          variant="outline"
          className={cn(
            'font-semibold capitalize',
            GRANT_STATUS_STYLES[grant.status],
          )}
        >
          {titleCase(grant.status)}
        </Badge>
      </td>
      <td className="px-5 py-4 text-slate-600">
        {formatDate(grant.startsAt)}
      </td>
      <td className="px-5 py-4 text-slate-600">
        {formatDate(grant.expiresAt)}
      </td>
      <td className="px-5 py-4 text-right font-semibold text-slate-900">
        {formatMoney(grant.price, grant.currency)}
      </td>
    </tr>
  );
}
