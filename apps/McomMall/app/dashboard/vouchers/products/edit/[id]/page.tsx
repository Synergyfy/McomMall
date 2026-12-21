'use client';

import React from 'react';
import { useForm } from 'react-hook-form';
import { VoucherProductForm } from '../../components/VoucherProductForm';
import { VoucherCardPreview } from '../../components/VoucherCardPreview';
import { CreateVoucherProductDto } from '@/service/vouchers/types';
import {
  useEditVoucherProduct,
  useGetVoucherProduct,
  useGetVoucherProducts,
} from '@/service/hooks/useVoucherService';
import { toast } from 'sonner';
import { useRouter, useParams } from 'next/navigation';
import { extractFile } from '@/lib/image-crop';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  Eye,
  Loader2,
  SearchX,
  Sparkles,
} from 'lucide-react';

export default function EditVoucherProductPage() {
  const router = useRouter();
  const params = useParams();
  const { id } = params;
  const { voucherProduct: individualProduct, isLoading: isSingularLoading } =
    useGetVoucherProduct(id as string);
  const { voucherProducts, isLoading: isPluralLoading } =
    useGetVoucherProducts();

  const voucherProduct =
    individualProduct || voucherProducts?.find((p) => p.id === id);
  const isLoading = isSingularLoading && isPluralLoading;

  const form = useForm<CreateVoucherProductDto>();
  const { handleSubmit, control, reset } = form;
  const editVoucherProduct = useEditVoucherProduct();
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (voucherProduct) {
      reset({
        ...voucherProduct,
        id: id as string,
        usage: voucherProduct.usage || 'both',
        maxReloadAmount:
          voucherProduct.maxReloadAmount ??
          (voucherProduct.allowReloading ? 500 : undefined),
        maxSharers:
          voucherProduct.maxSharers ??
          (voucherProduct.allowSharing ? 3 : undefined),
      });
    }
  }, [voucherProduct, reset, id]);

  const onSubmit = async (data: CreateVoucherProductDto) => {
    setIsSubmitting(true);
    try {
      let imageUrl: string | undefined;
      const backgroundFile = extractFile(data.backgroundImage);
      if (backgroundFile) {
        const formData = new FormData();
        formData.append('file', backgroundFile);

        const response = await fetch('/api/upload/vouchers', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          throw new Error('Failed to upload image');
        }

        const result = await response.json();
        imageUrl = result.secure_url;
      } else {
        imageUrl = voucherProduct?.backgroundImage;
      }

      const expiryDays = data.expiryDays;
      if (
        expiryDays !== undefined &&
        expiryDays !== null &&
        Number.isFinite(expiryDays) &&
        expiryDays < 1
      ) {
        toast.error('Expiry days must be a positive number.');
        setIsSubmitting(false);
        return;
      }

      await editVoucherProduct({
        id: id as string,
        updatedProduct: {
          ...data,
          usage: data.usage || voucherProduct?.usage || 'both',
          backgroundImage: imageUrl,
          expiryDays,
        },
      });
      toast.success('Voucher product updated successfully!');
      router.push('/dashboard/vouchers/products');
    } catch (error) {
      toast.error('An error occurred while updating the voucher product.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="text-sm font-semibold">Loading product details…</p>
      </div>
    );
  }

  if (!voucherProduct) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-3 py-8">
        <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-primary">
            <SearchX className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-black tracking-tight text-slate-900">
            Product not found
          </h2>
          <p className="mt-2 text-sm font-medium text-slate-500">
            We couldn&apos;t find the voucher product you&apos;re looking for.
          </p>
          <Button
            onClick={() => router.push('/dashboard/vouchers/products')}
            className="mt-5 h-11 rounded-full px-6 text-sm font-bold"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to products
          </Button>
        </div>
      </div>
    );
  }

  const statusLabel = voucherProduct.adminDisabled
    ? 'Delisted'
    : voucherProduct.approvalStatus === 'pending'
      ? 'Pending approval'
      : voucherProduct.approvalStatus === 'rejected'
        ? 'Rejected'
        : voucherProduct.isEnabled === false
          ? 'Inactive'
          : 'Live';
  const statusTone = voucherProduct.adminDisabled
    ? 'bg-slate-100 text-slate-600 ring-slate-200'
    : voucherProduct.approvalStatus === 'pending'
      ? 'bg-amber-50 text-amber-700 ring-amber-200'
      : voucherProduct.approvalStatus === 'rejected'
        ? 'bg-rose-50 text-rose-700 ring-rose-200'
        : voucherProduct.isEnabled === false
          ? 'bg-slate-100 text-slate-600 ring-slate-200'
          : 'bg-emerald-50 text-emerald-700 ring-emerald-200';

  return (
    <div className="min-h-full w-full bg-[#f8f9ff] px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      <div className="mx-auto w-full max-w-6xl space-y-6 pb-24 lg:pb-10">
        <header className="flex flex-row items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <button
              type="button"
              onClick={() => router.push('/dashboard/vouchers/products')}
              aria-label="Back to voucher products"
              className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-primary/30 hover:text-primary active:scale-95"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                Voucher products
              </p>
              <h1 className="truncate text-lg font-black tracking-tight text-slate-900 sm:text-2xl">
                Edit voucher product
              </h1>
              <p className="mt-0.5 truncate text-xs font-medium text-slate-500">
                {voucherProduct.name ||
                  'Update pricing, rules and appearance in real time.'}
              </p>
            </div>
          </div>

          <span
            className={`mt-0.5 inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-black uppercase tracking-wider ring-1 sm:px-3 sm:text-[10px] ${statusTone}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
            {statusLabel}
          </span>
        </header>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-6"
        >
          <div className="lg:col-span-7 xl:col-span-8">
            <VoucherProductForm
              form={form}
              isSubmitting={isSubmitting}
              onCancel={() => router.push('/dashboard/vouchers/products')}
            />
          </div>

          <div className="lg:col-span-5 xl:col-span-4">
            <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 lg:sticky lg:top-4">
              <div className="mb-4 flex items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.14em] text-slate-700">
                    <Eye className="h-3.5 w-3.5 text-primary" />
                    Live preview
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                    Updates instantly as you edit.
                  </p>
                </div>
                <Sparkles className="h-4 w-4 shrink-0 text-orange-300" />
              </div>

              <VoucherCardPreview control={control} />

              <p className="mt-4 text-center text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Customer wallet &amp; marketplace card
              </p>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
