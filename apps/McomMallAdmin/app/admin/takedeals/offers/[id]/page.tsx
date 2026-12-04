'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Eye,
  Link2,
  Loader2,
  Pause,
  Pencil,
  Rocket,
  Save,
  X,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import {
  useGetTakedealsOffer,
  useRejectTakedealsOffer,
  useResolveTakedealsOffer,
  useTakedealsOfferAction,
  useUpdateTakedealsOffer,
} from '@/service/takedeals/hook';
import {
  TakedealsCommissionModel,
  TakedealsOffer,
  TakedealsOfferType,
  TakedealsPromotionMethod,
  TakedealsVisibility,
  UpdateTakedealsOfferPayload,
} from '@/service/takedeals/types';
import PlanVariantMultiSelect from '@/app/admin/takedeals/components/PlanVariantMultiSelect';
import { OfferImagesEditor } from '@/app/admin/takedeals/components/OfferImagesEditor';
import {
  OfferActionDialog,
  OfferActionKind,
} from '@/app/admin/takedeals/components/OfferActionDialog';

const buildOfferForm = (
  offer: TakedealsOffer,
): UpdateTakedealsOfferPayload => ({
  title: offer.title,
  shortDescription: offer.shortDescription ?? '',
  description: offer.description ?? '',
  images: offer.images ?? [],
  imageSource: offer.imageSource ?? '',
  mcomSectorId: offer.mcomSectorId ?? '',
  mcomCategoryId: offer.mcomCategoryId ?? '',
  mcomSubCategoryId: offer.mcomSubCategoryId ?? '',
  offerType: offer.offerType,
  promotionMethod: offer.promotionMethod ?? undefined,
  campaignLabel: offer.campaignLabel ?? '',
  termsAndConditions: offer.termsAndConditions ?? '',
  countryCode: offer.countryCode,
  currency: 'GBP',
  commissionModel: offer.commissionModel ?? 'auto',
  visibility: offer.visibility ?? 'public',
  allowedPlanVariantIds: offer.allowedPlanVariantIds ?? [],
  isFeatured: offer.isFeatured,
  displayOrder: offer.displayOrder,
  adminDisabled: offer.adminDisabled,
  startDate: offer.startDate ? offer.startDate.slice(0, 10) : '',
  endDate: offer.endDate ? offer.endDate.slice(0, 10) : '',
});

const promotionMethodLabels: Record<TakedealsPromotionMethod, string> = {
  specific_destination: 'Specific destination',
  whole_merchant: 'Whole merchant',
};

const commissionModelLabels: Record<TakedealsCommissionModel, string> = {
  auto: 'Auto — TakeDeals chooses',
  CPA: 'CPA — commission per action',
  CPC: 'CPC — paid per click',
};

function ReadOnlyField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold uppercase text-slate-400">{label}</p>
      <div className="text-sm text-slate-700">{children}</div>
    </div>
  );
}

export default function TakedealsOfferDetailPage() {
  const params = useParams();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const { data: offer, isLoading } = useGetTakedealsOffer(id);
  const update = useUpdateTakedealsOffer();
  const resolve = useResolveTakedealsOffer();
  const action = useTakedealsOfferAction();
  const reject = useRejectTakedealsOffer();

  const [form, setForm] = useState<UpdateTakedealsOfferPayload>({});
  const [isEditing, setIsEditing] = useState(false);
  const [pendingAction, setPendingAction] = useState<OfferActionKind | null>(
    null,
  );

  const offerId = offer?.id;
  useEffect(() => {
    if (!offer) return;
    setForm(buildOfferForm(offer));
    setIsEditing(false);
    // Only re-initialise when switching offers; background refetches must not
    // discard in-progress edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerId]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading offer…
      </div>
    );
  }

  if (!offer) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        TakeDeals offer not found.
      </div>
    );
  }

  const set = <K extends keyof UpdateTakedealsOfferPayload>(
    key: K,
    value: UpdateTakedealsOfferPayload[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const audienceReady =
    form.visibility !== 'plan_only' ||
    (form.allowedPlanVariantIds?.length ?? 0) > 0;

  const startEditing = () => {
    setForm(buildOfferForm(offer));
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setForm(buildOfferForm(offer));
    setIsEditing(false);
  };

  const save = (onSuccess?: () => void) => {
    update.mutate(
      {
        id: offer.id,
        payload: {
          ...form,
          images: form.images ?? [],
          startDate: form.startDate || undefined,
          endDate: form.endDate || undefined,
        },
      },
      {
        onSuccess: () => {
          setIsEditing(false);
          onSuccess?.();
        },
      },
    );
  };

  const actionPending =
    update.isPending ||
    action.isPending ||
    reject.isPending ||
    resolve.isPending;

  const confirmAction = () => {
    if (!pendingAction) return;
    const close = () => setPendingAction(null);

    if (pendingAction === 'save') return save(close);
    if (pendingAction === 'resolve') {
      return resolve.mutate(offer.id, { onSuccess: close });
    }
    if (pendingAction === 'reject') {
      return reject.mutate(
        {
          id: offer.id,
          reviewNote: 'Rejected from the offer detail page.',
        },
        { onSuccess: close },
      );
    }
    return action.mutate(
      { id: offer.id, action: pendingAction },
      { onSuccess: close },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-black text-slate-900">
              {offer.title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Badge variant="outline">{offer.sourceType}</Badge>
              <Badge variant="outline">{offer.offerType}</Badge>
              <Badge
                variant="outline"
                className={
                  offer.approvalStatus === 'approved'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : offer.approvalStatus === 'rejected'
                      ? 'border-red-200 bg-red-50 text-red-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
                }
              >
                {offer.approvalStatus}
              </Badge>
              <Badge
                variant="outline"
                className={
                  offer.publicationStatus === 'published'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }
              >
                {offer.publicationStatus}
              </Badge>
              <Badge
                variant="outline"
                className={
                  offer.visibility === 'plan_only'
                    ? 'border-violet-200 bg-violet-50 text-violet-700'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }
              >
                {offer.visibility === 'plan_only' ? 'Plan-only' : 'Public'}
              </Badge>
              {offer.subId && <span>subId: {offer.subId}</span>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isEditing ? (
            <Badge
              variant="outline"
              className="self-center border-sky-200 bg-sky-50 px-3 py-1 text-sky-700"
            >
              Editing
            </Badge>
          ) : (
            <Button onClick={startEditing}>
              <Pencil className="mr-2 h-4 w-4" />
              Edit offer
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href={`/admin/takedeals/offers/${offer.id}/preview`}>
              <Eye className="mr-2 h-4 w-4" />
              Preview
            </Link>
          </Button>
          <Button
            variant="outline"
            onClick={() => setPendingAction('resolve')}
            disabled={resolve.isPending}
          >
            <Link2 className="mr-2 h-4 w-4" />
            Resolve link
          </Button>
          {offer.approvalStatus === 'pending' && (
            <Button
              variant="outline"
              onClick={() => setPendingAction('approve')}
              disabled={action.isPending || !offer.resolvedTrackingUrl}
            >
              <Check className="mr-2 h-4 w-4" />
              Approve
            </Button>
          )}
          {offer.approvalStatus === 'approved' &&
            offer.publicationStatus !== 'published' && (
              <Button
                onClick={() => setPendingAction('publish')}
                disabled={action.isPending}
              >
                <Rocket className="mr-2 h-4 w-4" />
                Publish
              </Button>
            )}
          {offer.publicationStatus === 'published' && (
            <Button
              variant="outline"
              onClick={() => setPendingAction('pause')}
              disabled={action.isPending}
            >
              <Pause className="mr-2 h-4 w-4" />
              Pause
            </Button>
          )}
          {offer.approvalStatus !== 'rejected' && (
            <Button
              variant="ghost"
              onClick={() => setPendingAction('reject')}
              disabled={reject.isPending}
            >
              <X className="mr-2 h-4 w-4" />
              Reject
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">MCOM presentation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isEditing ? (
                <>
                  <div className="space-y-2">
                    <Label>Display title</Label>
                    <Input
                      value={form.title ?? ''}
                      onChange={(event) => set('title', event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Short description</Label>
                    <Input
                      value={form.shortDescription ?? ''}
                      onChange={(event) =>
                        set('shortDescription', event.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Description</Label>
                    <Textarea
                      rows={4}
                      value={form.description ?? ''}
                      onChange={(event) =>
                        set('description', event.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Images</Label>
                    <OfferImagesEditor
                      value={form.images ?? []}
                      onChange={(images) => set('images', images)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Image source / usage note</Label>
                    <Input
                      value={form.imageSource ?? ''}
                      onChange={(event) =>
                        set('imageSource', event.target.value)
                      }
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Promotion method</Label>
                      <Select
                        value={form.promotionMethod ?? 'specific_destination'}
                        onValueChange={(value) =>
                          set(
                            'promotionMethod',
                            value as TakedealsPromotionMethod,
                          )
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="specific_destination">
                            Specific destination
                          </SelectItem>
                          <SelectItem value="whole_merchant">
                            Whole merchant
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Offer type</Label>
                      <Select
                        value={form.offerType ?? 'product'}
                        onValueChange={(value) =>
                          set('offerType', value as TakedealsOfferType)
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="product">Product</SelectItem>
                          <SelectItem value="service">Service</SelectItem>
                          <SelectItem value="coupon">Coupon</SelectItem>
                          <SelectItem value="deal">Deal</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Campaign label</Label>
                      <Input
                        value={form.campaignLabel ?? ''}
                        onChange={(event) =>
                          set('campaignLabel', event.target.value)
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Display order</Label>
                      <Input
                        type="number"
                        value={form.displayOrder ?? 0}
                        onChange={(event) =>
                          set('displayOrder', Number(event.target.value))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Start date</Label>
                      <Input
                        type="date"
                        value={form.startDate ?? ''}
                        onChange={(event) =>
                          set('startDate', event.target.value)
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>End date</Label>
                      <Input
                        type="date"
                        value={form.endDate ?? ''}
                        onChange={(event) => set('endDate', event.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Country</Label>
                      <Input
                        value={form.countryCode ?? 'GB'}
                        onChange={(event) =>
                          set('countryCode', event.target.value)
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Currency (GBP only)</Label>
                      <Input value="GBP" disabled readOnly />
                    </div>
                    <div className="space-y-2">
                      <Label>Earning model</Label>
                      <Select
                        value={form.commissionModel ?? 'auto'}
                        onValueChange={(value) =>
                          set(
                            'commissionModel',
                            value as TakedealsCommissionModel,
                          )
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto">
                            Auto — TakeDeals chooses
                          </SelectItem>
                          <SelectItem value="CPA">
                            CPA — commission per action
                          </SelectItem>
                          <SelectItem value="CPC">
                            CPC — paid per click
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-slate-500">
                        Saving writes the model onto the resolved tracking link.
                        Resolve again after saving if the link is missing.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Terms / conditions</Label>
                    <Textarea
                      rows={3}
                      value={form.termsAndConditions ?? ''}
                      onChange={(event) =>
                        set('termsAndConditions', event.target.value)
                      }
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-6">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={form.isFeatured ?? false}
                        onCheckedChange={(checked) =>
                          set('isFeatured', checked === true)
                        }
                      />
                      <Label>Featured</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={form.adminDisabled ?? false}
                        onCheckedChange={(checked) =>
                          set('adminDisabled', checked === true)
                        }
                      />
                      <Label>Admin disabled</Label>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <ReadOnlyField label="Display title">
                    <p className="text-base font-semibold text-slate-900">
                      {offer.title}
                    </p>
                  </ReadOnlyField>
                  <ReadOnlyField label="Short description">
                    {offer.shortDescription || (
                      <span className="text-slate-400">Not set</span>
                    )}
                  </ReadOnlyField>
                  <ReadOnlyField label="Description">
                    {offer.description ? (
                      <p className="whitespace-pre-wrap">{offer.description}</p>
                    ) : (
                      <span className="text-slate-400">Not set</span>
                    )}
                  </ReadOnlyField>
                  <ReadOnlyField label="Images">
                    {offer.images?.length ? (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {offer.images.map((url, index) => (
                          <a
                            key={`${url}-${index}`}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="group relative aspect-video overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Offer image ${index + 1}`}
                              className="h-full w-full object-cover"
                            />
                            {index === 0 && (
                              <span className="absolute left-2 top-2 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                                Primary
                              </span>
                            )}
                          </a>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400">No images</span>
                    )}
                  </ReadOnlyField>
                  <ReadOnlyField label="Image source / usage note">
                    {offer.imageSource || (
                      <span className="text-slate-400">Not set</span>
                    )}
                  </ReadOnlyField>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <ReadOnlyField label="Promotion method">
                      {offer.promotionMethod
                        ? promotionMethodLabels[offer.promotionMethod]
                        : '—'}
                    </ReadOnlyField>
                    <ReadOnlyField label="Offer type">
                      <span className="capitalize">{offer.offerType}</span>
                    </ReadOnlyField>
                    <ReadOnlyField label="Campaign label">
                      {offer.campaignLabel || '—'}
                    </ReadOnlyField>
                    <ReadOnlyField label="Display order">
                      {offer.displayOrder}
                    </ReadOnlyField>
                    <ReadOnlyField label="Start date">
                      {offer.startDate
                        ? new Date(offer.startDate).toLocaleDateString()
                        : 'Not set'}
                    </ReadOnlyField>
                    <ReadOnlyField label="End date">
                      {offer.endDate
                        ? new Date(offer.endDate).toLocaleDateString()
                        : 'Not set'}
                    </ReadOnlyField>
                    <ReadOnlyField label="Country">
                      {offer.countryCode}
                    </ReadOnlyField>
                    <ReadOnlyField label="Currency">
                      {offer.currency}
                    </ReadOnlyField>
                    <ReadOnlyField label="Earning model">
                      {commissionModelLabels[offer.commissionModel ?? 'auto']}
                    </ReadOnlyField>
                    <ReadOnlyField label="Flags">
                      <div className="flex flex-wrap gap-2">
                        <Badge
                          variant="outline"
                          className={
                            offer.isFeatured
                              ? 'border-violet-200 bg-violet-50 text-violet-700'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }
                        >
                          {offer.isFeatured ? 'Featured' : 'Not featured'}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={
                            offer.adminDisabled
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }
                        >
                          {offer.adminDisabled
                            ? 'Admin disabled'
                            : 'Admin enabled'}
                        </Badge>
                      </div>
                    </ReadOnlyField>
                  </div>
                  <ReadOnlyField label="Terms / conditions">
                    {offer.termsAndConditions ? (
                      <p className="whitespace-pre-wrap">
                        {offer.termsAndConditions}
                      </p>
                    ) : (
                      <span className="text-slate-400">Not set</span>
                    )}
                  </ReadOnlyField>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Audience</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isEditing ? (
                <>
                  <div className="space-y-2">
                    <Label>Visibility</Label>
                    <Select
                      value={form.visibility ?? 'public'}
                      onValueChange={(value) =>
                        setForm((current) => ({
                          ...current,
                          visibility: value as TakedealsVisibility,
                          allowedPlanVariantIds:
                            value === 'public'
                              ? []
                              : current.allowedPlanVariantIds,
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="public">
                          Public — all shoppers
                        </SelectItem>
                        <SelectItem value="plan_only">
                          Plan-only — selected business plans
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {form.visibility === 'plan_only' && (
                    <PlanVariantMultiSelect
                      value={form.allowedPlanVariantIds ?? []}
                      onChange={(ids) => set('allowedPlanVariantIds', ids)}
                    />
                  )}
                  {!audienceReady && (
                    <p className="text-xs text-amber-700">
                      Select at least one plan variant before saving a plan-only
                      offer.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <ReadOnlyField label="Visibility">
                    <Badge
                      variant="outline"
                      className={
                        offer.visibility === 'plan_only'
                          ? 'border-violet-200 bg-violet-50 text-violet-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }
                    >
                      {offer.visibility === 'plan_only'
                        ? 'Plan-only'
                        : 'Public'}
                    </Badge>
                    <p className="mt-1 text-xs text-slate-500">
                      {offer.visibility === 'plan_only'
                        ? 'Visible only to selected business plans in the Marketing dashboard, not on the public storefront.'
                        : 'Visible to all shoppers on the public storefront.'}
                    </p>
                  </ReadOnlyField>
                  {offer.visibility === 'plan_only' && (
                    <ReadOnlyField label="Plan variants">
                      {offer.allowedPlanVariantIds?.length ?? 0} selected
                    </ReadOnlyField>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Source (read-only)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Merchant
                </p>
                <p className="text-slate-800">
                  {offer.merchantName || offer.externalMerchantId || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Promotion method
                </p>
                <p className="text-slate-800">
                  {offer.promotionMethod === 'whole_merchant'
                    ? 'Whole merchant'
                    : offer.promotionMethod === 'specific_destination'
                      ? 'Specific destination'
                      : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Destination
                </p>
                <a
                  href={offer.destinationUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block truncate text-sky-700 hover:underline"
                >
                  {offer.destinationUrl}
                </a>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Tracking link
                </p>
                {offer.resolvedTrackingUrl ? (
                  <a
                    href={offer.resolvedTrackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate text-emerald-700 hover:underline"
                  >
                    {offer.resolvedTrackingUrl}
                  </a>
                ) : (
                  <p className="text-amber-700">Not resolved yet</p>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Earning model
                </p>
                <Badge variant="outline" className="mt-1 rounded-full">
                  {offer.commissionModel ?? 'auto'}
                </Badge>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Source IDs
                </p>
                <p className="text-xs text-slate-600">
                  Merchant: {offer.externalMerchantId || '—'}
                  <br />
                  Coupon: {offer.externalCouponId || '—'}
                  <br />
                  Programme: {offer.externalProgramId || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Storefront route
                </p>
                {offer.visibility === 'plan_only' ? (
                  <p className="text-xs text-violet-700">
                    Hidden from public /deals. Visible only in the business
                    Marketing dashboard.
                  </p>
                ) : (
                  <Link
                    href={`/takedeals/${offer.id}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                  >
                    /takedeals/{offer.id}
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Availability checks</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="flex items-center justify-between">
                <span className="text-slate-500">Upstream active</span>
                <Badge
                  variant="outline"
                  className={
                    offer.upstreamActive
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }
                >
                  {offer.upstreamActive ? 'Yes' : 'No'}
                </Badge>
              </p>
              <p className="flex items-center justify-between">
                <span className="text-slate-500">Tracking link</span>
                <Badge
                  variant="outline"
                  className={
                    offer.resolvedTrackingUrl
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
                  }
                >
                  {offer.resolvedTrackingUrl ? 'Resolved' : 'Missing'}
                </Badge>
              </p>
              <p className="flex items-center justify-between">
                <span className="text-slate-500">Admin disabled</span>
                <Badge variant="outline">
                  {offer.adminDisabled ? 'Yes' : 'No'}
                </Badge>
              </p>
              <p className="text-xs text-slate-500">
                Publishing requires approval, a resolved link, an active
                upstream offer and valid dates.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {isEditing && (
        <div className="sticky bottom-0 z-10 -mx-4 border-t border-sky-200 bg-sky-50/95 px-4 py-3 backdrop-blur-sm md:-mx-6 md:px-6">
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p className="mr-auto text-xs text-slate-600">
              Editing — presentation and audience changes are saved together.
            </p>
            <Button
              variant="outline"
              onClick={cancelEditing}
              disabled={update.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={() => setPendingAction('save')}
              disabled={update.isPending || !audienceReady}
            >
              {update.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Save changes
            </Button>
          </div>
        </div>
      )}

      <OfferActionDialog
        action={pendingAction}
        offerTitle={offer.title}
        isPending={actionPending}
        onCancel={() => setPendingAction(null)}
        onConfirm={confirmAction}
      />
    </div>
  );
}
