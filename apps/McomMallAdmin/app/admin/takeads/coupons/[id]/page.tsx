'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Loader2,
  Plus,
  Store,
  Ticket,
  X,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useGetTakeadsCoupon, useReviewTakeadsCoupon } from '@/service/takeads/hook';
import {
  TakeadsApprovalStatus,
  TakeadsPublicationStatus,
} from '@/service/takeads/types';
import {
  CouponReviewDecision,
  CouponReviewDialog,
} from '@/app/admin/takeads/components/CouponReviewDialog';

const approvalStyles: Record<TakeadsApprovalStatus, string> = {
  pending: 'border-amber-200 bg-amber-50 text-amber-700',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  rejected: 'border-red-200 bg-red-50 text-red-700',
};

const publicationStyles: Record<TakeadsPublicationStatus, string> = {
  unpublished: 'border-slate-200 bg-slate-50 text-slate-600',
  published: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  paused: 'border-amber-200 bg-amber-50 text-amber-700',
  expired: 'border-red-200 bg-red-50 text-red-700',
  withdrawn: 'border-slate-200 bg-slate-100 text-slate-500',
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
};

const formatDateTime = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
};

function DetailField({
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

export default function TakeadsCouponDetailPage() {
  const params = useParams();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const { data: coupon, isLoading } = useGetTakeadsCoupon(id);
  const review = useReviewTakeadsCoupon();
  const [pendingDecision, setPendingDecision] =
    useState<CouponReviewDecision | null>(null);

  const confirmReview = () => {
    if (!coupon || !pendingDecision) return;
    review.mutate(
      {
        id: coupon.id,
        payload: { approvalStatus: pendingDecision },
      },
      {
        onSuccess: () => setPendingDecision(null),
      },
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading coupon…
      </div>
    );
  }

  if (!coupon) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        TakeAds coupon not found.
      </div>
    );
  }

  const hasRawPayload =
    coupon.rawPayload && Object.keys(coupon.rawPayload).length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black text-slate-900">
                {coupon.name}
              </h1>
              <Badge
                variant="outline"
                className={approvalStyles[coupon.approvalStatus]}
              >
                {coupon.approvalStatus}
              </Badge>
              <Badge
                variant="outline"
                className={publicationStyles[coupon.publicationStatus]}
              >
                {coupon.publicationStatus}
              </Badge>
              <Badge
                variant="outline"
                className={
                  coupon.isActive
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }
              >
                {coupon.isActive ? 'Active upstream' : 'Inactive upstream'}
              </Badge>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              {coupon.code && (
                <span className="font-mono text-xs font-semibold text-slate-700">
                  {coupon.code}
                </span>
              )}
              <span>{coupon.externalCouponId}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link
              href={`/admin/takeads/offers/new?coupon=${encodeURIComponent(
                coupon.externalCouponId,
              )}`}
            >
              <Plus className="mr-2 h-4 w-4" />
              Create offer
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/admin/takeads/coupons">
              <Ticket className="mr-2 h-4 w-4" />
              Back to coupons
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Coupon details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {coupon.imageUrl && (
                <a
                  href={coupon.imageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block w-full max-w-xs overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={coupon.imageUrl}
                    alt={coupon.name}
                    className="h-auto w-full object-contain"
                  />
                </a>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <DetailField label="TakeAds coupon ID">
                  <p className="font-mono text-xs">
                    {coupon.externalCouponId}
                  </p>
                </DetailField>
                <DetailField label="Code">
                  {coupon.code ? (
                    <p className="font-mono text-xs font-semibold">
                      {coupon.code}
                    </p>
                  ) : (
                    <span className="text-slate-400">No code</span>
                  )}
                </DetailField>
                <DetailField label="Valid from">
                  {formatDate(coupon.startDate)}
                </DetailField>
                <DetailField label="Valid until">
                  {formatDate(coupon.endDate)}
                </DetailField>
                <DetailField label="Upstream status">
                  <Badge variant="outline">
                    {coupon.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </DetailField>
                <DetailField label="Last synced">
                  {formatDateTime(coupon.lastSyncedAt)}
                </DetailField>
              </div>
              <DetailField label="Description">
                {coupon.description ? (
                  <p className="whitespace-pre-wrap">{coupon.description}</p>
                ) : (
                  <span className="text-slate-400">
                    No description supplied by TakeAds.
                  </span>
                )}
              </DetailField>
              <DetailField label="Tracking link">
                {coupon.trackingLink ? (
                  <a
                    href={coupon.trackingLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 break-all text-sky-700 hover:underline"
                  >
                    {coupon.trackingLink}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : (
                  <span className="text-slate-400">Not supplied</span>
                )}
              </DetailField>
              <div className="grid gap-4 sm:grid-cols-2">
                <DetailField label="Language codes">
                  {coupon.languageCodes?.length ? (
                    <div className="flex flex-wrap gap-1">
                      {coupon.languageCodes.map((code) => (
                        <Badge
                          key={code}
                          variant="outline"
                          className="font-mono text-xs font-normal"
                        >
                          {code}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </DetailField>
                <DetailField label="Country codes">
                  {coupon.countryCodes?.length ? (
                    <div className="flex flex-wrap gap-1">
                      {coupon.countryCodes.map((code) => (
                        <Badge
                          key={code}
                          variant="outline"
                          className="font-mono text-xs font-normal"
                        >
                          {code}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </DetailField>
              </div>
              <DetailField label="Upstream category IDs">
                {coupon.upstreamCategoryIds?.length ? (
                  <div className="flex flex-wrap gap-1">
                    {coupon.upstreamCategoryIds.map((categoryId) => (
                      <Badge
                        key={categoryId}
                        variant="outline"
                        className="font-mono text-xs font-normal"
                      >
                        {categoryId}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <span className="text-slate-400">Not supplied</span>
                )}
              </DetailField>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">
                Raw TakeAds payload
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-xs text-slate-500">
                The coupon exactly as TakeAds returned it during the last sync.
                This is the source record behind the fields above.
              </p>
              {hasRawPayload ? (
                <details className="rounded-lg border border-slate-200 bg-slate-50">
                  <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-700">
                    Show raw payload
                  </summary>
                  <pre className="max-h-96 overflow-auto border-t border-slate-200 p-3 text-[11px] leading-5 text-slate-700">
                    {JSON.stringify(coupon.rawPayload, null, 2)}
                  </pre>
                </details>
              ) : (
                <p className="text-sm text-slate-400">
                  No raw payload was stored for this coupon.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Store className="h-4 w-4" />
                TakeAds merchant
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {coupon.merchant ? (
                <>
                  <Link
                    href={`/admin/takeads/merchants/${coupon.merchant.id}`}
                    className="font-semibold text-sky-700 hover:underline"
                  >
                    {coupon.merchant.name}
                  </Link>
                  {coupon.merchant.defaultDomain && (
                    <p className="text-xs text-slate-500">
                      {coupon.merchant.defaultDomain}
                    </p>
                  )}
                  <p className="font-mono text-xs text-slate-500">
                    {coupon.merchant.externalMerchantId}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">
                      {coupon.merchant.mcomStatus.replace('_', ' ')}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={
                        coupon.merchant.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }
                    >
                      {coupon.merchant.isActive
                        ? 'Active upstream'
                        : 'Inactive upstream'}
                    </Badge>
                  </div>
                </>
              ) : (
                <p className="text-slate-500">
                  {coupon.externalMerchantId
                    ? `Merchant ${coupon.externalMerchantId} has not been synced yet.`
                    : 'This coupon is not linked to a merchant.'}
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">MCOM review</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="flex items-center justify-between">
                <span className="text-slate-500">Approval</span>
                <Badge
                  variant="outline"
                  className={approvalStyles[coupon.approvalStatus]}
                >
                  {coupon.approvalStatus}
                </Badge>
              </p>
              <p className="flex items-center justify-between">
                <span className="text-slate-500">Publication</span>
                <Badge
                  variant="outline"
                  className={publicationStyles[coupon.publicationStatus]}
                >
                  {coupon.publicationStatus}
                </Badge>
              </p>
              <p className="flex items-center justify-between">
                <span className="text-slate-500">Admin disabled</span>
                <Badge variant="outline">
                  {coupon.adminDisabled ? 'Yes' : 'No'}
                </Badge>
              </p>
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    review.isPending || coupon.approvalStatus === 'approved'
                  }
                  onClick={() => setPendingDecision('approved')}
                >
                  <Check className="mr-1 h-3.5 w-3.5" />
                  Approve coupon
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  disabled={
                    review.isPending || coupon.approvalStatus === 'rejected'
                  }
                  onClick={() => setPendingDecision('rejected')}
                >
                  <X className="mr-1 h-3.5 w-3.5" />
                  Reject coupon
                </Button>
              </div>
              <p className="flex items-center justify-between">
                <span className="text-slate-500">Reviewed at</span>
                <span className="text-xs text-slate-700">
                  {formatDateTime(coupon.reviewedAt)}
                </span>
              </p>
              <p className="flex items-center justify-between gap-4">
                <span className="text-slate-500">Reviewed by</span>
                <span className="truncate font-mono text-xs text-slate-700">
                  {coupon.reviewedBy || '—'}
                </span>
              </p>
              {coupon.reviewNote && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  <p className="mb-1 font-semibold text-slate-800">
                    Review note
                  </p>
                  <p className="whitespace-pre-wrap">{coupon.reviewNote}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <CouponReviewDialog
        decision={pendingDecision}
        couponName={coupon.name}
        isPending={review.isPending}
        onCancel={() => setPendingDecision(null)}
        onConfirm={confirmReview}
      />
    </div>
  );
}
