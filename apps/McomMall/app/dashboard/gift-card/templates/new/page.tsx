'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, ImagePlus, Info, X } from 'lucide-react';
import { useAddGiftCardTemplate } from '@/service/gift-card/hook';
import { useBusinessId } from '@/hooks/useBusinessId';
import { RequireCapability } from '@/components/capability/RequireCapability';
import { useImageCrop } from '@/components/media/ImageCropProvider';

export default function NewGiftCardTemplatePage() {
  const router = useRouter();
  const { business, businessName } = useBusinessId();
  const createTemplate = useAddGiftCardTemplate();
  const { cropImage } = useImageCrop();

  const [name, setName] = useState(businessName ?? '');
  const [description, setDescription] = useState('');
  const [backgroundColor, setBackgroundColor] = useState('#ea580c');
  const [textColor, setTextColor] = useState('#ffffff');
  const [fixedAmounts, setFixedAmounts] = useState<number[]>([25, 50, 100]);
  const [fixedAmountInput, setFixedAmountInput] = useState('');
  const [allowCustomAmount, setAllowCustomAmount] = useState(false);
  const [minCustomAmount, setMinCustomAmount] = useState('10');
  const [maxCustomAmount, setMaxCustomAmount] = useState('500');
  const [allowReloading, setAllowReloading] = useState(false);
  const [allowGifting, setAllowGifting] = useState(false);
  const [allowSharing, setAllowSharing] = useState(false);
  const [maxReloadAmount, setMaxReloadAmount] = useState('500');
  const [maxSharers, setMaxSharers] = useState('3');
  const [expiryPeriodDays, setExpiryPeriodDays] = useState('365');
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [backgroundPreview, setBackgroundPreview] = useState<string | null>(
    null,
  );
  const [isUploading, setIsUploading] = useState(false);

  const addFixedAmount = (raw?: string) => {
    const candidate = (raw ?? fixedAmountInput).trim();
    if (!candidate) return;
    const value = Number(candidate);
    if (!Number.isFinite(value) || value <= 0) {
      setFixedAmountInput('');
      return;
    }
    setFixedAmounts((prev) =>
      prev.includes(value) ? prev : [...prev, value],
    );
    setFixedAmountInput('');
  };

  const handleFixedAmountKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === ',' || event.key === 'Enter') {
      event.preventDefault();
      addFixedAmount();
    }
  };

  const handleFixedAmountChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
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

  const removeFixedAmount = (amount: number) => {
    setFixedAmounts((prev) => prev.filter((value) => value !== amount));
  };

  const handleBackgroundChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file.');
      return;
    }
    const prepared = await cropImage(file, {
      showAspectOptions: true,
      title: 'Crop gift card background',
      description: 'Choose the card ratio or keep the full image.',
      maxDimension: 2400,
    });
    if (!prepared) return;
    setBackgroundFile(prepared);
    setBackgroundPreview(URL.createObjectURL(prepared));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      toast.error('Template name is required.');
      return;
    }

    // Commit whichever amount is currently typed but not yet comma/enter
    // terminated so users do not lose it on submit.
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
    if (finalAmounts.length === 0 && !allowCustomAmount) {
      toast.error(
        'Add at least one fixed amount or allow a custom amount.',
      );
      return;
    }
    if (allowCustomAmount) {
      const min = Number(minCustomAmount);
      const max = Number(maxCustomAmount);
      if (!Number.isFinite(min) || min <= 0) {
        toast.error('Minimum custom amount must be positive.');
        return;
      }
      if (!Number.isFinite(max) || max < min) {
        toast.error('Maximum custom amount must be at least the minimum.');
        return;
      }
    }
    if (allowReloading) {
      const limit = Number(maxReloadAmount);
      if (!Number.isFinite(limit) || limit <= 0) {
        toast.error('Maximum reload amount must be greater than £0.');
        return;
      }
    }
    if (allowSharing) {
      const limit = Number(maxSharers);
      if (!Number.isInteger(limit) || limit < 1) {
        toast.error(
          'Maximum number of people you can share with must be a whole number of at least 1.',
        );
        return;
      }
    }

    setIsUploading(true);
    try {
      let backgroundImageUrl: string | undefined;
      if (backgroundFile) {
        const uploadFormData = new FormData();
        uploadFormData.append('file', backgroundFile);
        const response = await fetch('/api/upload/gift-card', {
          method: 'POST',
          body: uploadFormData,
        });
        if (!response.ok) {
          throw new Error('Background image upload failed.');
        }
        const uploaded = await response.json();
        backgroundImageUrl = uploaded.secure_url;
      }

      await createTemplate.mutateAsync({
        name: name.trim(),
        description: description || undefined,
        backgroundImageUrl,
        backgroundColor,
        textColor,
        fixedAmounts: finalAmounts,
        allowCustomAmount,
        minCustomAmount: allowCustomAmount ? Number(minCustomAmount) : undefined,
        maxCustomAmount: allowCustomAmount ? Number(maxCustomAmount) : undefined,
        allowReloading,
        allowGifting,
        allowSharing,
        maxReloadAmount: allowReloading ? Number(maxReloadAmount) : undefined,
        maxSharers: allowSharing ? Number(maxSharers) : undefined,
        expiryPeriodDays: Number(expiryPeriodDays) || undefined,
        // Logo is assigned server-side from the verified business profile.
      });
      toast.success('Gift card template submitted for admin approval.');
      router.push('/dashboard/gift-card/templates');
    } catch (error: any) {
      toast.error(
        error?.message || 'Could not create the gift card template.',
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <RequireCapability resource="giftCards" checkLimit>
      <div className="min-h-full bg-[#fff8f5] p-4 sm:p-6">
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/gift-card/templates"
              className="rounded-full border border-gray-200 bg-white p-2 text-gray-500 hover:text-gray-900"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-2xl font-bold text-gray-900">
              New Gift Card Template
            </h1>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-gray-100 bg-white p-5 shadow-sm"
          >
            <div>
              <label className="text-xs font-semibold text-gray-500">
                Template name
              </label>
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
                Upload your own artwork. This is used as the card background
                across the storefront and customer wallet.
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
                    alt="Gift card background preview"
                    className="h-36 w-full rounded-lg object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setBackgroundFile(null);
                      setBackgroundPreview(null);
                    }}
                    className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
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
                      onClick={() => removeFixedAmount(amount)}
                      className="rounded-full hover:bg-orange-100"
                      aria-label={`Remove £${amount}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
                {fixedAmounts.length === 0 && (
                  <span className="text-xs text-gray-400">
                    No fixed amounts added yet.
                  </span>
                )}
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
                  <label className="text-xs font-semibold text-gray-500">Minimum</label>
                  <input
                    type="number"
                    value={minCustomAmount}
                    onChange={(event) => setMinCustomAmount(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500">Maximum</label>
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
                <label className="text-xs font-semibold text-gray-500">Card colour</label>
                <input
                  type="color"
                  value={backgroundColor}
                  onChange={(event) => setBackgroundColor(event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-gray-200"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">Text colour</label>
                <input
                  type="color"
                  value={textColor}
                  onChange={(event) => setTextColor(event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-gray-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-lg border border-gray-100 bg-gray-50/60 p-4 sm:grid-cols-3">
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={allowReloading}
                  onChange={(event) => setAllowReloading(event.target.checked)}
                />
                <span>
                  <span className="font-semibold">Allow reloading</span>
                  <span className="block text-[11px] text-gray-500">
                    Buyers can top up this card later.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={allowGifting}
                  onChange={(event) => setAllowGifting(event.target.checked)}
                />
                <span>
                  <span className="font-semibold">Allow gifting</span>
                  <span className="block text-[11px] text-gray-500">
                    Send the card to someone else at purchase.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={allowSharing}
                  onChange={(event) => setAllowSharing(event.target.checked)}
                />
                <span>
                  <span className="font-semibold">Allow sharing</span>
                  <span className="block text-[11px] text-gray-500">
                    Buyers can invite friends who must accept first.
                  </span>
                </span>
              </label>
            </div>

            {(allowReloading || allowSharing) && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                      A customer cannot add more than this in a single reload.
                    </p>
                  </div>
                )}
                {allowSharing && (
                  <div>
                    <label className="text-xs font-semibold text-gray-500">
                      Maximum people to share with
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={maxSharers}
                      onChange={(event) => setMaxSharers(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                    />
                    <p className="mt-1 text-[11px] text-gray-400">
                      The maximum number of friends a buyer can invite to share
                      this card.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Expiry period (days)
                </label>
                <input
                  type="number"
                  value={expiryPeriodDays}
                  onChange={(event) => setExpiryPeriodDays(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center gap-3 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
                {business?.logoUrl ? (
                  <img
                    src={business.logoUrl}
                    alt="Business logo"
                    className="h-10 w-10 rounded-lg object-contain bg-white border border-gray-200"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-400">
                    {(businessName || 'B').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="flex items-start gap-1 text-[11px] text-gray-500">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Your verified business logo is added to this template
                    automatically.
                  </span>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={createTemplate.isPending || isUploading}
              className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              {isUploading || createTemplate.isPending
                ? 'Creating…'
                : 'Create template'}
            </button>
          </form>
        </div>
      </div>
    </RequireCapability>
  );
}
