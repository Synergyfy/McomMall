'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  Check,
  CreditCard,
  Globe2,
  Loader2,
  Package,
  Plus,
  Sparkles,
  Ticket,
  Trash2,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useCreateAccessPassPlan } from '@/service/access-passes/hook';
import {
  DEFAULT_ACCESS_PASS_CONFIGURATION,
  AccessPassConfiguration,
} from '@/service/access-passes/types';
import { QuotaControl, QuotaGrid } from '@/app/admin/components/QuotaControl';

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const QUOTA_CONTROLS: Array<{
  limitKey: keyof AccessPassConfiguration['quotas'];
  allowKey?: keyof AccessPassConfiguration['quotas'];
  label: string;
  hint: string;
}> = [
  {
    limitKey: 'maxProducts',
    allowKey: 'allowProductListing',
    label: 'Products',
    hint: 'Product listings this pass can create',
  },
  {
    limitKey: 'maxServices',
    allowKey: 'allowServiceListing',
    label: 'Services',
    hint: 'Service listings this pass can create',
  },
  {
    limitKey: 'maxImagesPerListing',
    label: 'Images / listing',
    hint: 'Gallery images allowed per listing',
  },
  {
    limitKey: 'maxCouponTemplates',
    allowKey: 'allowCouponCreation',
    label: 'Coupons',
    hint: 'Coupon campaigns and coupon products',
  },
  {
    limitKey: 'maxVoucherTemplates',
    allowKey: 'allowVoucherCreation',
    label: 'Vouchers',
    hint: 'Voucher products this pass can create',
  },
  {
    limitKey: 'maxGiftCardTemplates',
    allowKey: 'allowGiftCardCreation',
    label: 'Gift cards',
    hint: 'Gift card templates this pass can create',
  },
  {
    limitKey: 'maxLoyaltyPrograms',
    allowKey: 'allowLoyaltyPrograms',
    label: 'Loyalty',
    hint: 'Loyalty programmes this pass can create',
  },
  {
    limitKey: 'maxPromotionalProductImports',
    allowKey: 'allowPromotionalProductImports',
    label: 'Promo products',
    hint: 'MCOM promotional products the business may import',
  },
  {
    limitKey: 'maxPromotionalServiceImports',
    allowKey: 'allowPromotionalServiceImports',
    label: 'Promo services',
    hint: 'MCOM promotional services the business may import',
  },
  {
    limitKey: 'featuredListingAllowance',
    label: 'Featured listings',
    hint: 'Active featured-placement slots',
  },
];

const FLAG_FIELDS: Array<{
  key: keyof AccessPassConfiguration['featureFlags'];
  label: string;
  description: string;
}> = [
  {
    key: 'priorityInSearch',
    label: 'Priority in search',
    description: 'Higher placement in marketplace search',
  },
  {
    key: 'advancedAnalytics',
    label: 'Advanced analytics',
    description: 'Access to the advanced analytics dashboard',
  },
  {
    key: 'dedicatedSupport',
    label: 'Dedicated support',
    description: 'Priority support channel and account help',
  },
];

export default function CreateAccessPassPage() {
  const router = useRouter();
  const createMutation = useCreateAccessPassPlan();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('0');
  const [currency, setCurrency] = useState('GBP');
  const [durationDays, setDurationDays] = useState('30');
  const [features, setFeatures] = useState<string[]>(['']);
  const [isActive, setIsActive] = useState(true);
  const [purchaseEnabled, setPurchaseEnabled] = useState(true);
  const [codeRedemptionEnabled, setCodeRedemptionEnabled] = useState(true);
  const [visibility, setVisibility] = useState<'public' | 'hidden'>('public');
  const [externalPlanId, setExternalPlanId] = useState('');
  const [externalPlanIdTouched, setExternalPlanIdTouched] = useState(false);
  const [configuration, setConfiguration] = useState<AccessPassConfiguration>({
    ...DEFAULT_ACCESS_PASS_CONFIGURATION,
    quotas: { ...DEFAULT_ACCESS_PASS_CONFIGURATION.quotas },
    featureFlags: { ...DEFAULT_ACCESS_PASS_CONFIGURATION.featureFlags },
    disabledNavIds: [],
  });
  const [error, setError] = useState<string | null>(null);

  const priceNumber = Number(price || 0);
  const durationNumber = Number(durationDays || 0);
  const isFree = Number.isFinite(priceNumber) && priceNumber <= 0;

  const summary = useMemo(
    () => [
      { label: 'Price', value: isFree ? 'Free' : `${currency} ${priceNumber}` },
      { label: 'Duration', value: `${durationNumber || 0} days` },
      {
        label: 'Products',
        value: configuration.quotas.allowProductListing
          ? configuration.quotas.maxProducts === -1
            ? 'Unlimited'
            : String(configuration.quotas.maxProducts)
          : 'Off',
      },
      {
        label: 'Services',
        value: configuration.quotas.allowServiceListing
          ? configuration.quotas.maxServices === -1
            ? 'Unlimited'
            : String(configuration.quotas.maxServices)
          : 'Off',
      },
      {
        label: 'Coupons',
        value: configuration.quotas.allowCouponCreation
          ? configuration.quotas.maxCouponTemplates === -1
            ? 'Unlimited'
            : String(configuration.quotas.maxCouponTemplates)
          : 'Off',
      },
      {
        label: 'Vouchers',
        value: configuration.quotas.allowVoucherCreation
          ? configuration.quotas.maxVoucherTemplates === -1
            ? 'Unlimited'
            : String(configuration.quotas.maxVoucherTemplates)
          : 'Off',
      },
    ],
    [configuration, currency, durationNumber, isFree, priceNumber],
  );

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugTouched) {
      const nextSlug = slugify(value);
      setSlug(nextSlug);
      if (!externalPlanIdTouched) setExternalPlanId(nextSlug);
    }
  };

  const updateQuota = (
    key: keyof AccessPassConfiguration['quotas'],
    value: number | boolean,
  ) => {
    setConfiguration((current) => ({
      ...current,
      quotas: { ...current.quotas, [key]: value },
    }));
  };

  const updateFlag = (
    key: keyof AccessPassConfiguration['featureFlags'],
    value: boolean,
  ) => {
    setConfiguration((current) => ({
      ...current,
      featureFlags: { ...current.featureFlags, [key]: value },
    }));
  };

  const updateFeature = (index: number, value: string) => {
    setFeatures((current) =>
      current.map((feature, i) => (i === index ? value : feature)),
    );
  };

  const addFeature = (afterIndex: number) => {
    setFeatures((current) => {
      const next = [...current];
      next.splice(afterIndex + 1, 0, '');
      return next;
    });
  };

  const removeFeature = (index: number) => {
    setFeatures((current) =>
      current.length <= 1 ? [''] : current.filter((_, i) => i !== index),
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Enter a name for the access pass.');
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setError('Slug must use lowercase letters, numbers and hyphens.');
      return;
    }
    if (!Number.isFinite(priceNumber) || priceNumber < 0) {
      setError('Price cannot be negative.');
      return;
    }
    if (
      !Number.isInteger(durationNumber) ||
      durationNumber < 1 ||
      durationNumber > 3650
    ) {
      setError('Duration must be between 1 and 3650 days.');
      return;
    }
    if (!purchaseEnabled && !codeRedemptionEnabled) {
      setError(
        'Enable at least one way to obtain the pass: purchase or code redemption.',
      );
      return;
    }

    try {
      await createMutation.mutateAsync({
        name: name.trim(),
        slug,
        description: description.trim() || undefined,
        price: priceNumber,
        currency: currency.toUpperCase(),
        durationDays: durationNumber,
        features: features.map((feature) => feature.trim()).filter(Boolean),
        configuration: {
          ...configuration,
          disabledNavIds: [],
        },
        isActive,
        purchaseEnabled,
        codeRedemptionEnabled,
        visibility,
        externalPlanId: externalPlanId.trim() || slug,
      });
      router.push('/admin/access-passes');
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Could not create the access pass.',
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-24 lg:pb-8">
      <div className="flex flex-col gap-3">
        <Button
          asChild
          variant="ghost"
          className="w-fit gap-2 px-0 text-slate-500 hover:text-slate-900"
        >
          <Link href="/admin/access-passes">
            <ArrowLeft className="h-4 w-4" /> Back to Access Passes
          </Link>
        </Button>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-600 text-white shadow-lg shadow-orange-600/20">
              <Ticket className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Create access pass
              </h1>
              <p className="text-sm text-slate-500">
                One price, one duration, one snapshotted capability bundle.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {summary.map((item) => (
              <span
                key={item.label}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
              >
                {item.label}: <span className="text-slate-900">{item.value}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <BadgeCheck className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-bold text-slate-900">Basics</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="ap-name">Name</Label>
                <Input
                  id="ap-name"
                  value={name}
                  onChange={(event) => handleNameChange(event.target.value)}
                  placeholder="Summer Boost"
                  className="mt-1.5 h-11"
                />
              </div>
              <div>
                <Label htmlFor="ap-slug">Slug</Label>
                <Input
                  id="ap-slug"
                  value={slug}
                  onChange={(event) => {
                    const nextSlug = slugify(event.target.value);
                    setSlugTouched(true);
                    setSlug(nextSlug);
                    if (!externalPlanIdTouched) setExternalPlanId(nextSlug);
                  }}
                  placeholder="summer-boost"
                  className="mt-1.5 h-11 font-mono text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Used in URLs and Central mapping.
                </p>
              </div>
              <div>
                <Label htmlFor="ap-external">Central plan ID</Label>
                <Input
                  id="ap-external"
                  value={externalPlanId}
                  onChange={(event) => {
                    setExternalPlanIdTouched(true);
                    setExternalPlanId(event.target.value);
                  }}
                  placeholder="Stable ID, e.g. mall-summer-boost"
                  className="mt-1.5 h-11"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Stable ID MCOM Central stores for bundles. Keep it unchanged
                  after publishing; defaults to the slug.
                </p>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="ap-description">Description</Label>
                <Textarea
                  id="ap-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Short marketing copy shown on the storefront."
                  className="mt-1.5 min-h-[84px] resize-y"
                />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-bold text-slate-900">
                Price & duration
              </h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="ap-price">Price</Label>
                <Input
                  id="ap-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  className="mt-1.5 h-11"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  0 = free pass, no payment provider.
                </p>
              </div>
              <div>
                <Label htmlFor="ap-currency">Currency</Label>
                <Input
                  id="ap-currency"
                  value={currency}
                  maxLength={3}
                  onChange={(event) =>
                    setCurrency(event.target.value.toUpperCase())
                  }
                  className="mt-1.5 h-11 font-mono uppercase"
                />
              </div>
              <div>
                <Label htmlFor="ap-duration">Duration (days)</Label>
                <Input
                  id="ap-duration"
                  type="number"
                  min={1}
                  max={3650}
                  value={durationDays}
                  onChange={(event) => setDurationDays(event.target.value)}
                  className="mt-1.5 h-11"
                />
              </div>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <Label>Marketing features</Label>
                <span className="text-[11px] font-medium text-slate-400">
                  {features.filter((feature) => feature.trim()).length} added
                </span>
              </div>
              <div className="mt-1.5 space-y-2">
                {features.map((feature, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500 sm:flex">
                      {index + 1}
                    </span>
                    <Input
                      value={feature}
                      onChange={(event) =>
                        updateFeature(index, event.target.value)
                      }
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          addFeature(index);
                        }
                      }}
                      placeholder={
                        index === 0
                          ? 'e.g. 5 product listings'
                          : 'Add the next feature'
                      }
                      className="h-11 flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`Add feature after ${index + 1}`}
                      onClick={() => addFeature(index)}
                      className="h-11 w-11 shrink-0 border-orange-200 text-orange-700 hover:bg-orange-50"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove feature ${index + 1}`}
                      onClick={() => removeFeature(index)}
                      disabled={features.length <= 1}
                      className="h-11 w-11 shrink-0 text-slate-400 hover:text-rose-600 disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => addFeature(features.length - 1)}
                className="mt-2 h-10 w-full border-dashed border-slate-300 text-slate-600 sm:w-auto"
              >
                <Plus className="h-4 w-4" />
                Add another feature
              </Button>
              <p className="mt-1 text-[11px] text-slate-400">
                Each line is shown as a bullet point on the storefront. Press
                Enter to add the next one.
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <Package className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-bold text-slate-900">
                Quotas & limits
              </h2>
            </div>
            <QuotaGrid>
              {QUOTA_CONTROLS.map((quota) => (
                <QuotaControl
                  key={quota.limitKey}
                  label={quota.label}
                  description={quota.hint}
                  allowed={
                    quota.allowKey
                      ? (configuration.quotas[quota.allowKey] as boolean)
                      : undefined
                  }
                  onAllowedChange={
                    quota.allowKey
                      ? (next) => updateQuota(quota.allowKey!, next)
                      : undefined
                  }
                  limit={
                    (configuration.quotas[quota.limitKey] as number | undefined) ??
                    0
                  }
                  onLimitChange={(next) => updateQuota(quota.limitKey, next)}
                />
              ))}
            </QuotaGrid>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-bold text-slate-900">
                Feature flags
              </h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {FLAG_FIELDS.map((field) => (
                <div
                  key={field.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800">
                      {field.label}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {field.description}
                    </p>
                  </div>
                  <Switch
                    checked={configuration.featureFlags[field.key]}
                    onCheckedChange={(checked) =>
                      updateFlag(field.key, checked)
                    }
                  />
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <Globe2 className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-bold text-slate-900">
                Availability
              </h2>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">Active</p>
                  <p className="text-[11px] text-slate-400">
                    Exists and can be granted
                  </p>
                </div>
                <Switch checked={isActive} onCheckedChange={setIsActive} />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Purchasable
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Show in the store and accept payment
                  </p>
                </div>
                <Switch
                  checked={purchaseEnabled}
                  onCheckedChange={setPurchaseEnabled}
                />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Code redemption
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Allow codes to unlock this pass
                  </p>
                </div>
                <Switch
                  checked={codeRedemptionEnabled}
                  onCheckedChange={setCodeRedemptionEnabled}
                />
              </div>
              <div>
                <Label htmlFor="ap-visibility">Visibility</Label>
                <select
                  id="ap-visibility"
                  value={visibility}
                  onChange={(event) =>
                    setVisibility(event.target.value as 'public' | 'hidden')
                  }
                  className="mt-1.5 h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-orange-200"
                >
                  <option value="public">Public — show in the store</option>
                  <option value="hidden">Hidden — grants only</option>
                </select>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-orange-200 bg-orange-50/60 p-5">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-bold text-slate-900">
                What happens next
              </h2>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                The pass appears on the Mall store immediately when active and
                purchasable.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Buyers get a snapshotted copy of these quotas and flags.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Plans still take precedence; passes apply as the fallback.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                You can generate codes and grant passes after saving.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white shadow-sm">
            <div className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-orange-400" />
              <h2 className="text-base font-bold">Builder summary</h2>
            </div>
            <dl className="mt-3 space-y-2 text-sm">
              {summary.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-3 border-b border-white/10 pb-2 last:border-0 last:pb-0"
                >
                  <dt className="text-white/60">{item.label}</dt>
                  <dd className="font-semibold">{item.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[11px] leading-relaxed text-white/50">
              Existing grants keep their own snapshot when you edit this pass
              later.
            </p>
          </section>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 p-4 pr-20 backdrop-blur lg:static lg:flex lg:justify-end lg:border-0 lg:bg-transparent lg:p-0 lg:pr-0">
        <div className="mx-auto flex w-full max-w-7xl gap-2 lg:justify-end">
          <Button
            asChild
            type="button"
            variant="outline"
            className="h-11 flex-1 lg:flex-none"
          >
            <Link href="/admin/access-passes">Cancel</Link>
          </Button>
          <Button
            type="submit"
            disabled={createMutation.isPending}
            className="h-11 flex-[2] bg-orange-600 text-white hover:bg-orange-700 lg:flex-none lg:px-8"
          >
            {createMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating…
              </>
            ) : (
              <>
                <Ticket className="h-4 w-4" />
                Create access pass
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
