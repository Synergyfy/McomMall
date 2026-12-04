'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Loader2,
  PackagePlus,
  Store,
  X,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useGetTakedealsMerchant,
  useReviewTakedealsMerchant,
} from '@/service/takedeals/hook';
import { TakedealsMerchantStatus } from '@/service/takedeals/types';
import {
  fetchCategories,
  fetchSectors,
  fetchSubcategories,
} from '@/app/admin/content/api';
import { Category, Sector, Subcategory } from '@/app/admin/types';
import MerchantEarnings from '@/app/admin/takedeals/components/MerchantEarnings';
import {
  TaxonomyCombobox,
  taxonomyValue,
} from '@/app/admin/takedeals/components/TaxonomyCombobox';
import {
  MerchantReviewDecision,
  MerchantReviewDialog,
} from '@/app/admin/takedeals/components/MerchantReviewDialog';

// TakeDeals can list 100+ markets. Show the first few inline and the rest on hover.
const VISIBLE_MARKET_CODES = 6;

const statusStyles: Record<TakedealsMerchantStatus, string> = {
  not_reviewed: 'border-amber-200 bg-amber-50 text-amber-700',
  accepted: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  rejected: 'border-red-200 bg-red-50 text-red-700',
  inactive: 'border-slate-200 bg-slate-50 text-slate-600',
};

function domainHref(domain: string) {
  const trimmed = domain.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function DomainLinks({
  domains,
  fallbackDomain,
}: {
  domains?: string[] | null;
  fallbackDomain?: string | null;
}) {
  const list = domains?.length
    ? domains
    : fallbackDomain
      ? [fallbackDomain]
      : [];
  if (!list.length) return <p className="text-sm text-slate-700">—</p>;

  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {list.map((domain) => (
        <li key={domain}>
          <a
            href={domainHref(domain)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm text-sky-700 hover:underline"
          >
            {domain}
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function MarketSummary({ countryCodes }: { countryCodes?: string[] | null }) {
  const codes = countryCodes ?? [];
  if (!codes.length) return <p className="text-sm text-slate-700">—</p>;

  const visible = codes.slice(0, VISIBLE_MARKET_CODES);
  const remaining = codes.length - visible.length;

  const badges = (
    <span className="flex flex-wrap items-center gap-1">
      {visible.map((code) => (
        <Badge
          key={code}
          variant="outline"
          className="border-slate-200 bg-slate-50 px-1.5 py-0 font-mono text-xs font-normal text-slate-700"
        >
          {code}
        </Badge>
      ))}
      {remaining > 0 && (
        <span className="text-xs font-medium text-sky-700 underline decoration-dotted underline-offset-2">
          +{remaining} more
        </span>
      )}
    </span>
  );

  if (remaining <= 0) return badges;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Show all ${codes.length} markets`}
          className="rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          {badges}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-sm">
        <p className="mb-1 font-semibold">{codes.length} markets</p>
        <p className="leading-relaxed">{codes.join(' · ')}</p>
      </TooltipContent>
    </Tooltip>
  );
}

export default function TakedealsMerchantDetailPage() {
  const params = useParams();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const { data: merchant, isLoading } = useGetTakedealsMerchant(id);
  const review = useReviewTakedealsMerchant();

  const [sectorId, setSectorId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subCategoryId, setSubCategoryId] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [pendingReview, setPendingReview] =
    useState<MerchantReviewDecision | null>(null);

  useEffect(() => {
    if (!merchant) return;
    setSectorId(merchant.mcomSectorId ?? '');
    setCategoryId(merchant.mcomCategoryId ?? '');
    setSubCategoryId(merchant.mcomSubCategoryId ?? '');
    setReviewNote(merchant.reviewNote ?? '');
  }, [merchant]);

  const { data: sectors = [], isLoading: sectorsLoading } = useQuery({
    queryKey: ['takedeals-merchant-taxonomy-sectors'],
    queryFn: fetchSectors,
  });
  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ['takedeals-merchant-taxonomy-categories'],
    queryFn: fetchCategories,
  });

  const selectedSector = sectors.find(
    (sector: Sector) => taxonomyValue(sector) === sectorId,
  );
  const sectorCategories = useMemo(
    () =>
      selectedSector
        ? categories.filter(
            (category: Category) => category.sectorId === selectedSector.id,
          )
        : categories,
    [categories, selectedSector],
  );
  const selectedCategory = sectorCategories.find(
    (category: Category) => taxonomyValue(category) === categoryId,
  );
  const { data: subcategories = [], isLoading: subcategoriesLoading } =
    useQuery({
      queryKey: [
        'takedeals-merchant-taxonomy-subcategories',
        selectedCategory?.id,
      ],
      queryFn: () => fetchSubcategories(selectedCategory!.id),
      enabled: !!selectedCategory?.id,
    });

  const sectorOptions = useMemo(
    () =>
      sectors.map((sector: Sector) => ({
        value: taxonomyValue(sector),
        label: sector.name,
        searchText: `${sector.name} ${sector.centralId ?? ''} ${sector.centralSlug ?? ''}`,
      })),
    [sectors],
  );
  const categoryOptions = useMemo(
    () =>
      sectorCategories.map((category: Category) => ({
        value: taxonomyValue(category),
        label: category.name,
        searchText: `${category.name} ${category.sectorName} ${category.centralId ?? ''} ${category.centralSlug ?? ''}`,
      })),
    [sectorCategories],
  );
  const subcategoryOptions = useMemo(
    () =>
      subcategories.map((subcategory: Subcategory) => ({
        value: taxonomyValue(subcategory),
        label: subcategory.name,
        searchText: `${subcategory.name} ${subcategory.categoryName} ${subcategory.centralId ?? ''} ${subcategory.centralSlug ?? ''}`,
      })),
    [subcategories],
  );

  const selectSector = (value: string) => {
    setSectorId(value);
    setCategoryId('');
    setSubCategoryId('');
  };
  const selectCategory = (value: string) => {
    setCategoryId(value);
    setSubCategoryId('');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading merchant…
      </div>
    );
  }

  if (!merchant) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        TakeDeals merchant not found.
      </div>
    );
  }

  const reviewAs = (status: TakedealsMerchantStatus) => {
    if (status !== 'accepted' && status !== 'rejected') return;
    setPendingReview(status);
  };

  const confirmReview = () => {
    if (!pendingReview) return;
    review.mutate(
      {
        id: merchant.id,
        payload: {
          status: pendingReview,
          mcomSectorId: sectorId || undefined,
          mcomCategoryId: categoryId || undefined,
          mcomSubCategoryId: subCategoryId || undefined,
          reviewNote: reviewNote || undefined,
        },
      },
      { onSuccess: () => setPendingReview(null) },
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
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black text-slate-900">
                {merchant.name}
              </h1>
              <Badge
                variant="outline"
                className={statusStyles[merchant.mcomStatus]}
              >
                {merchant.mcomStatus.replace('_', ' ')}
              </Badge>
              <Badge
                variant="outline"
                className={
                  merchant.isActive
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }
              >
                {merchant.isActive ? 'Active upstream' : 'Inactive upstream'}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {merchant.defaultDomain || merchant.externalMerchantId}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {merchant.mcomStatus === 'accepted' ? (
            <>
              <Button asChild>
                <Link
                  href={`/admin/takedeals/offers/new?merchantId=${encodeURIComponent(
                    merchant.externalMerchantId,
                  )}&promotionMethod=whole_merchant`}
                >
                  <Store className="mr-2 h-4 w-4" />
                  Promote whole merchant
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link
                  href={`/admin/takedeals/offers/new?merchantId=${encodeURIComponent(
                    merchant.externalMerchantId,
                  )}&promotionMethod=specific_destination`}
                >
                  <PackagePlus className="mr-2 h-4 w-4" />
                  Add specific destination
                </Link>
              </Button>
            </>
          ) : (
            <Button
              onClick={() => reviewAs('accepted')}
              disabled={review.isPending}
            >
              <Check className="mr-2 h-4 w-4" />
              Accept merchant
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => reviewAs('rejected')}
            disabled={review.isPending}
          >
            <X className="mr-2 h-4 w-4" />
            Reject
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/admin/takedeals/merchants">Back to list</Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Programme review</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase text-slate-400">
                    TakeDeals merchant ID
                  </p>
                  <p className="font-mono text-xs text-slate-700">
                    {merchant.externalMerchantId}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase text-slate-400">
                    Market
                  </p>
                  <MarketSummary countryCodes={merchant.countryCodes} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase text-slate-400">
                    Currency
                  </p>
                  <p className="text-sm text-slate-700">
                    {merchant.currencyCode || '—'}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase text-slate-400">
                    Deeplinks
                  </p>
                  <p className="text-sm text-slate-700">
                    {merchant.deeplinkAllowed ? 'Allowed' : 'Not allowed'}
                  </p>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Description
                </p>
                <p className="whitespace-pre-wrap text-sm text-slate-700">
                  {merchant.description ||
                    'No description supplied by TakeDeals.'}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Domains
                </p>
                <DomainLinks
                  domains={merchant.domains}
                  fallbackDomain={merchant.defaultDomain}
                />
              </div>
              <MerchantEarnings
                commission={merchant.commissionMetadata}
                currency={merchant.currencyCode}
                preferredCountry={
                  merchant.countryCodes?.find((code) => code === 'GB') ??
                  merchant.countryCodes?.[0] ??
                  'GB'
                }
                title="TakeDeals earnings data"
              />
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase text-slate-400">
                  Upstream tracking link
                </p>
                <p className="text-xs text-slate-500">
                  The merchant-level affiliate link TakeDeals supplied for this
                  merchant. It is reference only — MCOM does not use it for your
                  listings. Each published offer gets its own tracking link and
                  subId when you resolve it.
                </p>
                {merchant.trackingLink ? (
                  <a
                    href={merchant.trackingLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-sky-700 hover:underline"
                  >
                    Open tracking link
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <p className="text-sm text-slate-400">Not supplied</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">
                MCOM Mall classification
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <TaxonomyCombobox
                label="Sector"
                hint="Central Hub sector. Type to search. Changing it clears the category and subcategory."
                value={sectorId || undefined}
                options={sectorOptions}
                placeholder={
                  sectorsLoading ? 'Loading sectors…' : 'Select sector'
                }
                loading={sectorsLoading}
                onChange={selectSector}
              />
              <TaxonomyCombobox
                label="Category"
                hint="Central Hub category filtered by the selected sector. Type to search; changing it clears the subcategory."
                value={categoryId || undefined}
                options={categoryOptions}
                placeholder={
                  !sectorId
                    ? 'Select a sector first'
                    : categoriesLoading
                      ? 'Loading categories…'
                      : 'Select category'
                }
                loading={categoriesLoading}
                disabled={!sectorId}
                onChange={selectCategory}
              />
              <TaxonomyCombobox
                label="Subcategory"
                hint="Central Hub subcategory filtered by the selected category. Type to search by name, ID or slug."
                value={subCategoryId || undefined}
                options={subcategoryOptions}
                placeholder={
                  !categoryId
                    ? 'Select a category first'
                    : subcategoriesLoading
                      ? 'Loading subcategories…'
                      : 'Select subcategory'
                }
                loading={subcategoriesLoading}
                disabled={!categoryId}
                onChange={setSubCategoryId}
              />
              <div className="space-y-2 sm:col-span-3">
                <Label>Review note</Label>
                <Textarea
                  rows={3}
                  value={reviewNote}
                  onChange={(event) => setReviewNote(event.target.value)}
                  placeholder="Why this merchant was accepted or rejected"
                />
              </div>
              <div className="flex flex-wrap gap-2 sm:col-span-3">
                <Button
                  onClick={() => reviewAs('accepted')}
                  disabled={review.isPending}
                >
                  <Check className="mr-2 h-4 w-4" />
                  Save & accept
                </Button>
                <Button
                  variant="outline"
                  onClick={() => reviewAs('rejected')}
                  disabled={review.isPending}
                >
                  <X className="mr-2 h-4 w-4" />
                  Save & reject
                </Button>
              </div>
            </CardContent>
            <CardFooter className="border-t border-slate-100 pt-4">
              <p className="text-xs leading-5 text-slate-500">
                This section is only a way of classifying the merchant in MCOM
                Mall. Choosing a sector, category and subcategory decides where
                the merchant and its products are listed, so shoppers can browse
                and filter them. It does not change the TakeDeals data we store
                or publish anything.
              </p>
            </CardFooter>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Review status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="flex items-center justify-between">
                <span className="text-slate-500">Last synced</span>
                <span className="text-slate-700">
                  {merchant.lastSyncedAt
                    ? new Date(merchant.lastSyncedAt).toLocaleString()
                    : '—'}
                </span>
              </p>
              <p className="flex items-center justify-between">
                <span className="text-slate-500">Reviewed at</span>
                <span className="text-slate-700">
                  {merchant.reviewedAt
                    ? new Date(merchant.reviewedAt).toLocaleString()
                    : '—'}
                </span>
              </p>
              <p className="flex items-center justify-between">
                <span className="text-slate-500">Reviewed by</span>
                <span className="font-mono text-xs text-slate-700">
                  {merchant.reviewedBy || '—'}
                </span>
              </p>
              {merchant.mcomStatus === 'accepted' && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  Products can now be created from this merchant. Each product
                  still needs its own approval and publication.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Imported offers</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {!merchant.offers.length ? (
                <p className="px-4 py-8 text-center text-sm text-slate-500">
                  No offers yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Offer</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {merchant.offers.slice(0, 10).map((offer) => (
                      <TableRow key={offer.id}>
                        <TableCell>
                          <Link
                            href={`/admin/takedeals/offers/${offer.id}`}
                            className="line-clamp-1 text-sm font-medium text-sky-700 hover:underline"
                          >
                            {offer.title}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {offer.approvalStatus} / {offer.publicationStatus}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <MerchantReviewDialog
        decision={pendingReview}
        merchantName={merchant.name}
        isPending={review.isPending}
        onCancel={() => setPendingReview(null)}
        onConfirm={confirmReview}
      />
    </div>
  );
}
