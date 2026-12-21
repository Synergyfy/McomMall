'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, ImagePlus, X } from 'lucide-react';
import { useCreateCouponProduct } from '@/service/coupon-products/hooks';
import { useImageCrop } from '@/components/media/ImageCropProvider';

export default function NewCouponProductPage() {
  const router = useRouter();
  const create = useCreateCouponProduct();
  const { cropImage } = useImageCrop();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fixedAmounts, setFixedAmounts] = useState<number[]>([25, 50, 100]);
  const [fixedAmountInput, setFixedAmountInput] = useState('');
  const [allowCustomAmount, setAllowCustomAmount] = useState(false);
  const [minCustomAmount, setMinCustomAmount] = useState('10');
  const [maxCustomAmount, setMaxCustomAmount] = useState('500');
  const [allowReloading, setAllowReloading] = useState(false);
  const [maxReloadAmount, setMaxReloadAmount] = useState('500');
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [backgroundPreview, setBackgroundPreview] = useState<string | null>(null);
  const [textColor, setTextColor] = useState('#ffffff');
  const [isUploading, setIsUploading] = useState(false);

  const addFixedAmount = (raw?: string) => {
    const candidate = (raw ?? fixedAmountInput).trim();
    if (!candidate) return;
    const value = Number(candidate);
    if (!Number.isFinite(value) || value <= 0) {
      setFixedAmountInput('');
      return;
    }
    setFixedAmounts((prev) => (prev.includes(value) ? prev : [...prev, value]));
    setFixedAmountInput('');
  };

  const handleFixedAmountKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === ',' || event.key === 'Enter') {
      event.preventDefault();
      addFixedAmount();
    }
  };

  const handleFixedAmountChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    if (!value.includes(',')) {
      setFixedAmountInput(value);
      return;
    }
    const parts = value.split(',');
    const trailing = parts.pop() ?? '';
    parts.forEach((part) => addFixedAmount(part));
    setFixedAmountInput(trailing);
  };

  const handleBackgroundChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file.');
      return;
    }
    const prepared = await cropImage(file, {
      showAspectOptions: true,
      title: 'Crop coupon background',
      description: 'Choose a ratio or keep the full image.',
      maxDimension: 2400,
    });
    if (!prepared) return;
    setBackgroundFile(prepared);
    setBackgroundPreview(URL.createObjectURL(prepared));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      toast.error('Product name is required.');
      return;
    }
    if (
      allowReloading &&
      (!Number.isFinite(Number(maxReloadAmount)) ||
        Number(maxReloadAmount) <= 0)
    ) {
      toast.error('Maximum reload amount must be greater than £0.');
      return;
    }
    let finalAmounts = [...fixedAmounts];
    const pending = Number(fixedAmountInput.trim());
    if (
      fixedAmountInput.trim() &&
      Number.isFinite(pending) &&
      pending > 0 &&
      !finalAmounts.includes(pending)
    ) {
      finalAmounts = [...finalAmounts, pending];
    }

    setIsUploading(true);
    try {
      let backgroundImage: string | undefined;
      if (backgroundFile) {
        const uploadData = new FormData();
        uploadData.append('file', backgroundFile);
        const uploadResponse = await fetch('/api/upload/coupons', {
          method: 'POST',
          body: uploadData,
        });
        if (!uploadResponse.ok) {
          throw new Error('Background image upload failed.');
        }
        const uploaded = await uploadResponse.json();
        backgroundImage = uploaded.secure_url;
      }

      await create.mutateAsync({
        name: name.trim(),
        description,
        fixedAmounts: finalAmounts,
        allowCustomAmount,
        minCustomAmount: allowCustomAmount ? Number(minCustomAmount) : undefined,
        maxCustomAmount: allowCustomAmount ? Number(maxCustomAmount) : undefined,
        backgroundImage: backgroundImage || undefined,
        textColor,
        allowReloading,
        maxReloadAmount: allowReloading ? Number(maxReloadAmount) : undefined,
        isEnabled: true,
      } as any);
      toast.success('Coupon product submitted for admin approval.');
      router.push('/dashboard/coupons/products');
    } catch (error: any) {
      toast.error(error?.message || 'Could not create the coupon product.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="min-h-full bg-[#fff8f5] p-4 sm:p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/coupons/products"
            className="rounded-full border border-gray-200 bg-white p-2 text-gray-500 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">New Coupon Product</h1>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-gray-100 bg-white p-5 shadow-sm"
        >
          <div>
            <label className="text-xs font-semibold text-gray-500">Name</label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500">
              Description
            </label>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500">
              Background image
            </label>
            <p className="mt-0.5 text-[11px] text-gray-400">
              Upload your own background artwork for this coupon template.
            </p>
            <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-4 text-sm font-medium text-gray-600 hover:bg-gray-100">
              <ImagePlus className="h-4 w-4" />
              {backgroundFile ? 'Change background image' : 'Upload background image'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleBackgroundChange}
                disabled={isUploading}
              />
            </label>
            {backgroundPreview && (
              <div className="mt-3 relative">
                <img
                  src={backgroundPreview}
                  alt="Coupon background preview"
                  className="h-36 w-full rounded-lg object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setBackgroundFile(null);
                    setBackgroundPreview(null);
                  }}
                  className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white"
                  aria-label="Remove background image"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500">
              Fixed amounts
            </label>
            <input
              value={fixedAmountInput}
              onChange={handleFixedAmountChange}
              onKeyDown={handleFixedAmountKeyDown}
              onBlur={() => addFixedAmount()}
              placeholder="Type an amount then press comma or Enter"
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {fixedAmounts.map((amount) => (
                <span
                  key={amount}
                  className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700"
                >
                  £{amount}
                  <button
                    type="button"
                    onClick={() =>
                      setFixedAmounts((prev) => prev.filter((value) => value !== amount))
                    }
                    className="rounded-full hover:bg-orange-100"
                    aria-label={`Remove £${amount}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={allowCustomAmount}
              onChange={(event) => setAllowCustomAmount(event.target.checked)}
            />
            Allow custom amount
          </label>
          {allowCustomAmount && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Minimum
                </label>
                <input
                  type="number"
                  value={minCustomAmount}
                  onChange={(event) => setMinCustomAmount(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Maximum
                </label>
                <input
                  type="number"
                  value={maxCustomAmount}
                  onChange={(event) => setMaxCustomAmount(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-gray-500">Text colour</label>
              <input
                type="color"
                value={textColor}
                onChange={(event) => setTextColor(event.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-gray-200"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={allowReloading}
                onChange={(event) => setAllowReloading(event.target.checked)}
              />
              Allow reloading
            </label>
          </div>
          {allowReloading && (
            <div>
              <label className="text-xs font-semibold text-gray-500">
                Maximum reload amount (£)
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={maxReloadAmount}
                onChange={(event) => setMaxReloadAmount(event.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-gray-400">
                Maximum amount a customer can add in a single reload.
              </p>
            </div>
          )}
          <button
            type="submit"
            disabled={create.isPending || isUploading}
            className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            {create.isPending || isUploading
              ? 'Creating…'
              : 'Create coupon product'}
          </button>
        </form>
      </div>
    </div>
  );
}
