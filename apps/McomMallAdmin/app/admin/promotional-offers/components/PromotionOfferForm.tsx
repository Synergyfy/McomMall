'use client';

import { useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import {
  BadgePercent,
  Building2,
  ChevronLeft,
  Eye,
  Image as ImageIcon,
  Info,
  Link2,
  Loader2,
  Package,
  Save,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ImageUpload } from '@/components/ui/image-upload';
import PlanVariantMultiSelect from '@/app/admin/takeads/components/PlanVariantMultiSelect';
import {
  fetchCategories,
  fetchSectors,
  fetchSubcategories,
} from '@/app/admin/content/api';
import {
  AdminPromotionOffer,
  CreatePromotionOfferPayload,
  PromotionOfferingType,
} from '@/service/promotional-offers/types';

interface PromotionOfferFormProps {
  offeringType: PromotionOfferingType;
  initial?: AdminPromotionOffer;
  isSaving?: boolean;
  onSubmit: (payload: CreatePromotionOfferPayload) => void;
}

function FieldLabel({
  children,
  hint,
}: {
  children: ReactNode;
  hint: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <Label>{children}</Label>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label="Field help"
            className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs">
          {hint}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

const isValidHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

// Selects use the stable MCOM Central Hub ID, falling back to the local
// taxonomy ID for rows that have not been mirrored yet.
const taxonomyValue = (row: { id: string; centralId?: string | null }) =>
  row.centralId || row.id;

const sameTaxonomyName = (left?: string | null, right?: string | null) =>
  !!left &&
  !!right &&
  left.trim().toLowerCase() === right.trim().toLowerCase();

const emptyDefaults = (
  offeringType: PromotionOfferingType,
): CreatePromotionOfferPayload => ({
  name: '',
  offeringType,
  sectorId: '',
  sector: '',
  categoryId: '',
  category: '',
  subCategoryId: '',
  subCategory: '',
  brand: '',
  tags: [],
  shortDescription: '',
  description: '',
  images: [],
  price: undefined,
  salePrice: undefined,
  currency: 'GBP',
  destinationUrl: '',
  ctaText: 'Buy now',
  visibility: 'public',
  allowedPlanVariantIds: [],
  status: 'draft',
  startDate: '',
  endDate: '',
  termsAndConditions: '',
  isFeatured: false,
  displayOrder: 0,
});

export default function PromotionOfferForm({
  offeringType,
  initial,
  isSaving,
  onSubmit,
}: PromotionOfferFormProps) {
  const router = useRouter();
  const { register, handleSubmit, setValue, watch, reset } =
    useForm<CreatePromotionOfferPayload>({
      defaultValues: emptyDefaults(offeringType),
    });

  const values = watch();
  const images = values.images ?? [];
  const visibility = values.visibility ?? 'public';
  const selectedPlanVariantIds = values.allowedPlanVariantIds ?? [];

  const { data: sectors = [] } = useQuery({
    queryKey: ['admin-promotion-sectors'],
    queryFn: fetchSectors,
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['admin-promotion-categories'],
    queryFn: fetchCategories,
  });

  const filteredSectors = sectors;
  const selectedSector = useMemo(
    () =>
      sectors.find((sector) => taxonomyValue(sector) === values.sectorId) ??
      sectors.find((sector) => sameTaxonomyName(sector.name, values.sector)),
    [sectors, values.sectorId, values.sector],
  );
  const selectedCategory = useMemo(
    () =>
      categories.find(
        (category) => taxonomyValue(category) === values.categoryId,
      ) ??
      categories.find((category) =>
        sameTaxonomyName(category.name, values.category),
      ),
    [categories, values.categoryId, values.category],
  );
  // The subcategory endpoint expects the local category UUID, not the
  // Central ID used by the select controls.
  const localCategoryId = selectedCategory?.id;
  const filteredCategories = useMemo(
    () =>
      selectedSector
        ? categories.filter(
            (category) => category.sectorId === selectedSector.id,
          )
        : categories,
    [categories, selectedSector],
  );
  const { data: subcategories = [] } = useQuery({
    queryKey: ['admin-promotion-subcategories', localCategoryId],
    queryFn: () => fetchSubcategories(localCategoryId as string),
    enabled: !!localCategoryId,
  });

  useEffect(() => {
    if (!initial) return;
    reset({
      ...emptyDefaults(offeringType),
      name: initial.name,
      offeringType: initial.offeringType,
      sectorId: initial.sectorId ?? '',
      sector: initial.sector ?? '',
      categoryId: initial.categoryId ?? '',
      category: initial.category ?? '',
      subCategoryId: initial.subCategoryId ?? '',
      subCategory: initial.subCategory ?? '',
      brand: initial.brand ?? '',
      shortDescription: initial.shortDescription ?? '',
      description: initial.description ?? '',
      images: initial.images ?? [],
      tags: initial.tags ?? [],
      currency: initial.currency ?? 'GBP',
      destinationUrl: initial.destinationUrl,
      ctaText: initial.ctaText ?? 'Buy now',
      visibility: initial.visibility ?? 'public',
      allowedPlanVariantIds: initial.allowedPlanVariantIds ?? [],
      status: initial.status ?? 'draft',
      startDate: initial.startDate
        ? new Date(initial.startDate).toISOString().slice(0, 16)
        : '',
      endDate: initial.endDate
        ? new Date(initial.endDate).toISOString().slice(0, 16)
        : '',
      termsAndConditions: initial.termsAndConditions ?? '',
      price: initial.price ?? undefined,
      salePrice: initial.salePrice ?? undefined,
      isFeatured: initial.isFeatured ?? false,
      displayOrder: initial.displayOrder ?? 0,
    });
  }, [initial, offeringType, reset]);

  // Legacy offers only contain taxonomy names. As soon as the mirrored rows
  // load, resolve those names to stable IDs so subsequent saves use IDs.
  useEffect(() => {
    if (!initial) return;
    if (!values.sectorId && values.sector) {
      const match = sectors.find((sector) =>
        sameTaxonomyName(sector.name, values.sector),
      );
      if (match) setValue('sectorId', taxonomyValue(match));
    }
    if (!values.categoryId && values.category) {
      const match = categories.find((category) =>
        sameTaxonomyName(category.name, values.category),
      );
      if (match) setValue('categoryId', taxonomyValue(match));
    }
    if (!values.subCategoryId && values.subCategory) {
      const match = subcategories.find((subcategory) =>
        sameTaxonomyName(subcategory.name, values.subCategory),
      );
      if (match) setValue('subCategoryId', taxonomyValue(match));
    }
  }, [
    initial,
    sectors,
    categories,
    subcategories,
    values.sectorId,
    values.sector,
    values.categoryId,
    values.category,
    values.subCategoryId,
    values.subCategory,
    setValue,
  ]);

  const updateImage = (index: number, url: string) => {
    const next = [...images];
    next[index] = url;
    setValue('images', next.filter((value) => value !== undefined));
  };

  const addImageSlot = () => setValue('images', [...images, '']);

  const removeImage = (index: number) => {
    const next = images.filter((_, position) => position !== index);
    setValue('images', next.length ? next : ['']);
  };

  const submitWithStatus = (status: 'draft' | 'active') => {
    handleSubmit((data) => {
      if (!data.name?.trim()) {
        toast.error('Offer name is required.');
        return;
      }

      if (!data.destinationUrl?.trim()) {
        toast.error('External purchase link is required.');
        return;
      }
      if (!isValidHttpUrl(data.destinationUrl.trim())) {
        toast.error(
          'External purchase link must be a valid http:// or https:// URL.',
        );
        return;
      }

      if (data.startDate && data.endDate) {
        const start = new Date(data.startDate);
        const end = new Date(data.endDate);
        if (
          Number.isNaN(start.getTime()) ||
          Number.isNaN(end.getTime())
        ) {
          toast.error('Please enter valid start and end dates.');
          return;
        }
        if (start.getTime() > end.getTime()) {
          toast.error('Start date cannot be later than the end date.');
          return;
        }
      }

      const numeric = (value: unknown) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : undefined;
      };

      const price = numeric(data.price);
      const salePrice = numeric(data.salePrice);

      if (salePrice !== undefined) {
        if (price === undefined) {
          toast.error('Display price is required when a sale price is set.');
          return;
        }
        if (salePrice >= price) {
          toast.error('Sale price must be lower than the display price.');
          return;
        }
      }

      const planVariantIds =
        data.visibility === 'plan_only'
          ? data.allowedPlanVariantIds ?? []
          : [];
      if (data.visibility === 'plan_only' && planVariantIds.length === 0) {
        toast.error('Select at least one plan variant for plan-only access.');
        return;
      }

      onSubmit({
        ...data,
        offeringType,
        status,
        // Send both IDs and canonical names; the API resolves IDs and keeps
        // the legacy name columns in sync.
        sector:
          sectors.find((sector) => taxonomyValue(sector) === data.sectorId)
            ?.name ?? data.sector,
        category:
          categories.find(
            (category) => taxonomyValue(category) === data.categoryId,
          )?.name ?? data.category,
        subCategory:
          subcategories.find(
            (subcategory) => taxonomyValue(subcategory) === data.subCategoryId,
          )?.name ?? data.subCategory,
        images: (data.images ?? []).filter(Boolean),
        tags: (data.tags ?? []).filter(Boolean),
        ctaText: data.ctaText?.trim() || 'View offer',
        price,
        salePrice,
        visibility: data.visibility ?? 'public',
        allowedPlanVariantIds: planVariantIds,
        startDate: data.startDate || undefined,
        endDate: data.endDate || undefined,
      });
    })();
  };

  const previewPrice = values.salePrice ?? values.price ?? undefined;

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            {initial ? 'Edit' : 'Create'} Promotional{' '}
            {offeringType === 'service' ? 'Service' : 'Product'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Add the external page where customers buy the product or pay for the
            service. This promotion is independent of affiliate networks.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push('/admin/promotional-offers')}
        >
          Cancel
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <form className="space-y-6" onSubmit={(event) => event.preventDefault()}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4 text-orange-500" />
                Offer details
              </CardTitle>
              <CardDescription>
                The name, taxonomy, brand and copy shown to businesses and
                customers. Only the name is required.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <FieldLabel hint="The public title of the offer. Keep it short and descriptive.">
                  Name <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  {...register('name', { required: true })}
                  placeholder={
                    offeringType === 'service'
                      ? 'e.g. Luxury Spa Day for Two'
                      : 'e.g. Designer Leather Handbag'
                  }
                />
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <FieldLabel hint="Top-level category used for filtering in the marketplace.">
                    Sector
                  </FieldLabel>
                  <Select
                    value={values.sectorId || ''}
                    onValueChange={(value) => {
                      setValue('sectorId', value);
                      setValue(
                        'sector',
                        sectors.find(
                          (sector) => taxonomyValue(sector) === value,
                        )?.name ?? '',
                      );
                      setValue('categoryId', '');
                      setValue('category', '');
                      setValue('subCategoryId', '');
                      setValue('subCategory', '');
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select sector" />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredSectors.map((sector) => (
                        <SelectItem
                          key={sector.id}
                          value={taxonomyValue(sector)}
                        >
                          {sector.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <FieldLabel hint="Second-level category. Options are limited to the chosen sector.">
                    Category
                  </FieldLabel>
                  <Select
                    value={values.categoryId || ''}
                    onValueChange={(value) => {
                      setValue('categoryId', value);
                      setValue(
                        'category',
                        categories.find(
                          (category) => taxonomyValue(category) === value,
                        )?.name ?? '',
                      );
                      setValue('subCategoryId', '');
                      setValue('subCategory', '');
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredCategories.map((category) => (
                        <SelectItem
                          key={category.id}
                          value={taxonomyValue(category)}
                        >
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <FieldLabel hint="Most specific category. Options depend on the chosen category.">
                    Subcategory
                  </FieldLabel>
                  <Select
                    value={values.subCategoryId || ''}
                    onValueChange={(value) => {
                      setValue('subCategoryId', value);
                      setValue(
                        'subCategory',
                        subcategories.find(
                          (subcategory) => taxonomyValue(subcategory) === value,
                        )?.name ?? '',
                      );
                    }}
                    disabled={!values.categoryId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select subcategory" />
                    </SelectTrigger>
                    <SelectContent>
                      {subcategories.map((subcategory) => (
                        <SelectItem
                          key={subcategory.id}
                          value={taxonomyValue(subcategory)}
                        >
                          {subcategory.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <FieldLabel hint="Optional brand or provider name shown on the offer card.">
                    Brand (optional)
                  </FieldLabel>
                  <Input
                    {...register('brand')}
                    placeholder="Brand or provider name"
                  />
                </div>
                <div className="space-y-2">
                  <FieldLabel hint="Comma-separated keywords used for search and discovery.">
                    Tags (comma separated)
                  </FieldLabel>
                  <Input
                    value={(values.tags ?? []).join(', ')}
                    onChange={(event) =>
                      setValue(
                        'tags',
                        event.target.value
                          .split(',')
                          .map((tag) => tag.trim())
                          .filter(Boolean),
                      )
                    }
                    placeholder="summer, beauty, gift"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <FieldLabel hint="One-line summary used on cards and previews.">
                  Short description
                </FieldLabel>
                <Textarea
                  {...register('shortDescription')}
                  rows={2}
                  placeholder="One-line summary shown on cards"
                />
              </div>
              <div className="space-y-2">
                <FieldLabel hint="Detailed description shown on the offer detail view.">
                  Full description
                </FieldLabel>
                <Textarea
                  {...register('description')}
                  rows={5}
                  placeholder="Describe the product or service and what the customer gets."
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ImageIcon className="h-4 w-4 text-orange-500" />
                Images
              </CardTitle>
              <CardDescription>
                The first image is used on cards and previews; extra images are
                available on the offer detail view.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {(images.length ? images : ['']).map((image, index) => (
                <div key={index} className="rounded-xl border p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <FieldLabel hint="Upload or paste an image URL. The first image is used as the cover.">
                      Image {index + 1}
                    </FieldLabel>
                    {(images.length > 1 || image) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-red-500"
                        onClick={() => removeImage(index)}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Remove
                      </Button>
                    )}
                  </div>
                  <ImageUpload
                    value={image}
                    onChange={(url) => updateImage(index, url)}
                  />
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={addImageSlot}
              >
                Add another image
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-orange-500" />
                Pricing
              </CardTitle>
              <CardDescription>
                Display price is what customers see. Sale price is optional and
                must be lower than the display price.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <FieldLabel hint="The normal price shown to customers. Required when a sale price is set.">
                  Display price (£)
                </FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  {...register('price', { valueAsNumber: true })}
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-2">
                <FieldLabel hint="Optional discounted price. Must be lower than the display price.">
                  Sale price (£)
                </FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  {...register('salePrice', { valueAsNumber: true })}
                  placeholder="Optional"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Link2 className="h-4 w-4 text-orange-500" />
                External purchase link
              </CardTitle>
              <CardDescription>
                Customers are sent directly to this page to complete the
                purchase or payment. No affiliate tracking is added.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <FieldLabel hint="The full http:// or https:// URL where the customer buys the product or pays for the service.">
                  Purchase / payment link{' '}
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  {...register('destinationUrl', { required: true })}
                  placeholder="https://example.com/product/123"
                />
                <p className="text-xs text-slate-500">
                  Customers are sent directly to this page to buy the product or
                  pay for the service. No affiliate tracking is added.
                </p>
              </div>
              <div className="space-y-2">
                <FieldLabel hint="Text shown on the button customers click to open the external link.">
                  Button text
                </FieldLabel>
                <Input
                  {...register('ctaText')}
                  maxLength={60}
                  placeholder="Buy now, Click here…"
                />
                <p className="text-xs text-slate-500">
                  Used on the storefront button, e.g. “Buy now” or “Click here”.
                  Leave blank to use “View offer”.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4 text-orange-500" />
                Plan access
              </CardTitle>
              <CardDescription>
                Limit this offer to businesses on selected subscription plans.
                Choose all plans to make it available to every eligible
                business.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <FieldLabel hint="Limit the offer to businesses on selected subscription plans. Plan-only offers are hidden from everyone else.">
                  Plan access
                </FieldLabel>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setValue('visibility', 'public');
                      setValue('allowedPlanVariantIds', []);
                    }}
                    className={`rounded-xl border p-4 text-left ${
                      visibility === 'public'
                        ? 'border-orange-500 bg-orange-50'
                        : 'border-slate-200'
                    }`}
                  >
                    <p className="font-semibold text-slate-900">
                      All plans
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Any eligible business can see and add this offer.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setValue('visibility', 'plan_only')}
                    className={`rounded-xl border p-4 text-left ${
                      visibility === 'plan_only'
                        ? 'border-orange-500 bg-orange-50'
                        : 'border-slate-200'
                    }`}
                  >
                    <p className="font-semibold text-slate-900">
                      Selected plan variants
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Only businesses on the chosen plans can see and add it.
                    </p>
                  </button>
                </div>
                {visibility === 'plan_only' && (
                  <PlanVariantMultiSelect
                    value={selectedPlanVariantIds}
                    onChange={(ids) =>
                      setValue('allowedPlanVariantIds', ids)
                    }
                  />
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BadgePercent className="h-4 w-4 text-orange-500" />
                Promotion window &amp; terms
              </CardTitle>
              <CardDescription>
                The offer is hidden outside this window. Terms are shown wherever
                the offer is displayed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <FieldLabel hint="When the offer becomes visible. It cannot be later than the end date.">
                    Start date
                  </FieldLabel>
                  <Input
                    type="datetime-local"
                    {...register('startDate')}
                  />
                </div>
                <div className="space-y-2">
                  <FieldLabel hint="When the offer stops being visible. It must be on or after the start date.">
                    End date
                  </FieldLabel>
                  <Input type="datetime-local" {...register('endDate')} />
                </div>
              </div>
              <div className="space-y-2">
                <FieldLabel hint="Conditions customers should know before completing the purchase.">
                  Terms and conditions
                </FieldLabel>
                <Textarea
                  {...register('termsAndConditions')}
                  rows={4}
                  placeholder="Promotion terms, eligibility, and redemption instructions."
                />
              </div>
              <div className="flex items-start gap-2">
                <Checkbox
                  checked={!!values.isFeatured}
                  onCheckedChange={(checked) =>
                    setValue('isFeatured', !!checked)
                  }
                />
                <div>
                  <FieldLabel hint="Moves this offer to the top of the marketplace once a business adds it.">
                    Prioritise this offer in the marketplace
                  </FieldLabel>
                  <p className="mt-1 text-xs text-slate-500">
                    The offer only appears in the marketplace after a business
                    adds it, and it is shown under that business&apos;s name.
                    This flag moves claimed offers to the top.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => submitWithStatus('draft')}
            >
              <Save className="mr-2 h-4 w-4" />
              Save as draft
            </Button>
            <Button
              type="button"
              className="bg-orange-500 hover:bg-orange-600"
              disabled={isSaving}
              onClick={() => submitWithStatus('active')}
            >
              {isSaving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Publish offer
            </Button>
          </div>
        </form>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Eye className="h-4 w-4 text-orange-500" />
                Storefront preview
              </CardTitle>
              <CardDescription>
                How the offer will look once a business adds it to its
                storefront.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-2xl border border-dashed border-sky-200 bg-white shadow-sm">
                <div className="relative aspect-[4/3] bg-sky-50">
                  {images.filter(Boolean)[0] ? (
                    <img
                      src={images.filter(Boolean)[0]}
                      alt={values.name || 'Offer preview'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sky-300">
                      <BadgePercent className="h-10 w-10" />
                    </div>
                  )}
                  <Badge className="absolute left-3 top-3 border-0 bg-sky-600 text-white hover:bg-sky-600">
                    MCOM Promotional
                  </Badge>
                </div>
                <div className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-sky-700">
                    {values.brand || 'MCOM promotion'}
                  </p>
                  <h3 className="mt-1 font-bold text-slate-900">
                    {values.name || 'Offer name'}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                    {values.shortDescription ||
                      values.description ||
                      'Offer description will appear here.'}
                  </p>
                  <p className="mt-3 text-lg font-black text-slate-900">
                    {previewPrice
                      ? `£${Number(previewPrice).toFixed(2)}`
                      : 'Price on partner site'}
                  </p>
                  <div className="mt-3 rounded-xl bg-sky-600 px-4 py-2 text-center text-sm font-bold text-white">
                    {values.ctaText?.trim() || 'View offer'}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Customers are taken to the external page to complete the
                purchase or payment.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-2 p-4 text-xs text-slate-500">
              <p className="flex items-center gap-2 font-semibold text-slate-700">
                <ChevronLeft className="h-3 w-3" />
                MCOM keeps ownership
              </p>
              <p>
                The offer stays a separate external record. It is not added to
                the business&apos;s own product or service catalogue and cannot
                be edited by the business.
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
