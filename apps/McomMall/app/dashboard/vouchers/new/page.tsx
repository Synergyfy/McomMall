'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Coins,
  Eye,
  FileText,
  ImagePlus,
  Info,
  Layers,
  QrCode,
  Rocket,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { useAddVoucherProduct } from '@/service/hooks/useVoucherService';
import { CURRENCY, cn } from '@/lib/utils';
import { RequireCapability } from '@/components/capability/RequireCapability';
import { useImageCrop } from '@/components/media/ImageCropProvider';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import {
  VoucherCardPreviewView,
  type VoucherCardPreviewValues,
} from '@/app/dashboard/vouchers/products/components/VoucherCardPreview';

type StepType = 1 | 2;

const fieldClass =
  'w-full rounded-xl border border-slate-200 bg-[#f8f9ff] px-3.5 py-3 text-base text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/20 sm:text-sm';

const labelClass =
  'mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600';

function FieldLabel({
  htmlFor,
  children,
  action,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label htmlFor={htmlFor} className={cn(labelClass, 'mb-0')}>
        {children}
      </label>
      {action}
    </div>
  );
}

function SectionCard({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-primary">
          {icon}
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-black tracking-tight text-slate-900">
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-[11px] font-medium leading-snug text-slate-500">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  onCheckedChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-[#f8f9ff]/70 px-3.5 py-3">
      <label
        htmlFor={id}
        className="min-w-0 flex-1 cursor-pointer"
      >
        <span className="block text-sm font-bold leading-tight text-slate-800">
          {label}
        </span>
        {description ? (
          <span className="mt-1 block text-[11px] font-medium leading-snug text-slate-500">
            {description}
          </span>
        ) : null}
      </label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="shrink-0 data-[state=checked]:bg-primary"
      />
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2.5 last:border-none last:pb-0">
      <dt className="shrink-0 text-xs font-semibold text-slate-400">{label}</dt>
      <dd className="min-w-0 truncate text-right text-xs font-bold text-slate-800">
        {value}
      </dd>
    </div>
  );
}

const formatDisplayDate = (value: string) => {
  if (!value) return '';
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

function MobileWalletPreview({
  values,
  amountLabel,
  rules,
}: {
  values: VoucherCardPreviewValues;
  amountLabel: string;
  rules: string;
}) {
  return (
    <div className="flex justify-center">
      <div className="relative w-full max-w-[280px] rounded-[2.2rem] border-[6px] border-slate-900 bg-slate-900 p-1.5 shadow-2xl">
        <div className="relative flex min-h-[500px] flex-col overflow-hidden rounded-[1.7rem] bg-[#f8f9ff]">
          <div className="absolute left-1/2 top-1.5 z-20 h-4 w-16 -translate-x-1/2 rounded-full bg-slate-900" />
          <div className="flex items-center justify-between px-5 pb-1 pt-4 text-[9px] font-bold text-slate-400">
            <span>9:41</span>
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
              <span className="h-1.5 w-3 rounded-sm bg-slate-300" />
            </div>
          </div>
          <div className="flex-1 space-y-3 overflow-hidden px-3.5 pb-4 pt-3">
            <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500">
              <ArrowLeft className="h-3 w-3 text-primary" />
              My wallet
            </div>
            <VoucherCardPreviewView values={values} className="w-full" />
            <div className="rounded-2xl border border-slate-100 bg-white p-3.5 text-center shadow-sm">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-slate-300">
                <QrCode className="h-10 w-10" />
              </div>
              <p className="mt-2 text-[10px] font-black text-slate-800">
                Scan at counter
              </p>
              <p className="mt-0.5 truncate text-[9px] font-medium text-slate-400">
                {amountLabel}
              </p>
              <span className="mt-2 inline-block rounded-md bg-[#f8f9ff] px-2.5 py-1 font-mono text-[9px] font-bold tracking-widest text-slate-500 ring-1 ring-slate-200">
                CODE ON PUBLISH
              </span>
            </div>
            <p className="line-clamp-2 px-1 text-center text-[9px] font-medium leading-relaxed text-slate-400">
              {rules || 'Redemption rules will appear here.'}
            </p>
          </div>
          <div className="mx-auto mb-2 h-1 w-16 shrink-0 rounded-full bg-slate-300" />
        </div>
      </div>
    </div>
  );
}

function PosterPreview({
  values,
  amountLabel,
  rules,
  backgroundPreview,
}: {
  values: VoucherCardPreviewValues;
  amountLabel: string;
  rules: string;
  backgroundPreview: string | null;
}) {
  return (
    <div className="flex justify-center">
      <div className="relative w-full max-w-[320px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="relative flex h-40 items-center justify-center overflow-hidden bg-gradient-to-br from-orange-500 via-orange-600 to-red-600">
          {backgroundPreview ? (
            <img
              src={backgroundPreview}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-80"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/15 to-black/20" />
          <div className="absolute left-4 top-4 max-w-[75%] truncate rounded-full bg-white/95 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-primary shadow-sm">
            Save {amountLabel}
          </div>
          <Sparkles className="relative h-14 w-14 text-white/90 drop-shadow-lg" />
        </div>
        <div className="space-y-4 p-5 text-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">
              Storefront exclusive
            </p>
            <h3 className="mt-1 break-words text-xl font-black tracking-tight text-primary">
              {values.name?.trim() || 'Your voucher'}
            </h3>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-[#f8f9ff] p-3 text-left">
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-black uppercase tracking-wider text-slate-800">
                Scan to claim
              </p>
              <p className="mt-1 line-clamp-3 text-[10px] font-medium leading-relaxed text-slate-500">
                {rules ||
                  'Scan the QR code to save this voucher directly to your mobile wallet.'}
              </p>
            </div>
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-orange-200 bg-white text-primary">
              <QrCode className="h-8 w-8" />
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-[9px] font-bold uppercase tracking-wider text-slate-400">
            <span>Terms apply</span>
            <span>Storefront</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VoucherCreatorWizard() {
  const router = useRouter();
  const addVoucherProduct = useAddVoucherProduct();
  const { cropImage } = useImageCrop();
  const [step, setStep] = useState<StepType>(1);

  // --- WIZARD FORM STATE ---
  const [voucherType] = useState('gift_voucher');
  const [name, setName] = useState('');
  const [fixedAmounts, setFixedAmounts] = useState<number[]>([10, 25, 50]);
  const [fixedAmountInput, setFixedAmountInput] = useState('');
  const [allowCustomAmount, setAllowCustomAmount] = useState(false);
  const [minCustomAmount, setMinCustomAmount] = useState('10');
  const [maxCustomAmount, setMaxCustomAmount] = useState('500');
  const [allowReloading, setAllowReloading] = useState(false);
  const [allowGifting, setAllowGifting] = useState(false);
  const [allowSharing, setAllowSharing] = useState(false);
  const [maxReloadAmount, setMaxReloadAmount] = useState('500');
  const [maxSharers, setMaxSharers] = useState('3');
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [backgroundPreview, setBackgroundPreview] = useState<string | null>(
    null,
  );
  const [expiryDate, setExpiryDate] = useState('');
  const [rules, setRules] = useState('');
  const [distributionChannels] = useState<string[]>([
    'storefront',
    'email',
    'qr',
  ]);

  // Preview view toggle (mobile vs poster)
  const [previewView, setPreviewView] = useState<'mobile' | 'poster'>('mobile');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Earliest selectable expiry date (today, in local time)
  const todayISO = useMemo(() => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .split('T')[0];
  }, []);

  const expiryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (backgroundPreview) URL.revokeObjectURL(backgroundPreview);
    };
  }, [backgroundPreview]);

  // Open the native date picker when clicking anywhere in the field,
  // not only on the calendar icon.
  const handleExpiryClick = (e: React.MouseEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    if (typeof (input as any).showPicker === 'function') {
      try {
        (input as any).showPicker();
      } catch {
        // Picker may already be open or unsupported in this browser.
      }
    }
  };

  // Helper validation for steps
  const isExpiryValid = !expiryDate || expiryDate >= todayISO;

  const pendingFixedAmount = Number(fixedAmountInput.trim());
  const hasPendingFixedAmount =
    fixedAmountInput.trim() !== '' &&
    Number.isFinite(pendingFixedAmount) &&
    pendingFixedAmount > 0 &&
    !fixedAmounts.includes(pendingFixedAmount);
  const parsedFixedAmounts = hasPendingFixedAmount
    ? [...fixedAmounts, pendingFixedAmount]
    : fixedAmounts;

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
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === ',' || e.key === 'Enter') {
      e.preventDefault();
      addFixedAmount();
    }
  };

  const handleFixedAmountChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const value = e.target.value;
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
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file.');
      return;
    }
    const prepared = await cropImage(file, {
      showAspectOptions: true,
      title: 'Crop voucher background',
      description: 'Choose a ratio or keep the full image.',
      maxDimension: 2400,
    });
    if (!prepared) return;
    setBackgroundFile(prepared);
    setBackgroundPreview(URL.createObjectURL(prepared));
  };

  const customRangeValid =
    !allowCustomAmount ||
    (Number(minCustomAmount) > 0 &&
      Number(maxCustomAmount) >= Number(minCustomAmount));

  const reloadLimitValid =
    !allowReloading ||
    (Number.isFinite(Number(maxReloadAmount)) &&
      Number(maxReloadAmount) > 0);

  const shareLimitValid =
    !allowSharing ||
    (Number.isInteger(Number(maxSharers)) && Number(maxSharers) >= 1);

  const hasPurchaseAmounts =
    parsedFixedAmounts.length > 0 || allowCustomAmount;

  const amountLabel = parsedFixedAmounts.length
    ? `${parsedFixedAmounts
        .slice(0, 3)
        .map((amount) => `${CURRENCY}${amount}`)
        .join(' · ')}${
        parsedFixedAmounts.length > 3
          ? ` +${parsedFixedAmounts.length - 3}`
          : ''
      }`
    : allowCustomAmount
      ? `Custom ${CURRENCY}${minCustomAmount}–${CURRENCY}${maxCustomAmount}`
      : 'No amount set';

  const previewValues: VoucherCardPreviewValues = {
    name,
    description:
      rules ||
      `Spendable voucher — choose ${amountLabel}.`,
    fixedAmounts: parsedFixedAmounts,
    allowCustomAmount,
    minCustomAmount: allowCustomAmount ? minCustomAmount : undefined,
    maxCustomAmount: allowCustomAmount ? maxCustomAmount : undefined,
    expiryDate: expiryDate || null,
    usage: 'both',
    allowReloading,
    allowGifting,
    allowSharing,
    isEnabled: true,
    backgroundImage: backgroundPreview || undefined,
  };

  const validateStepOne = (): string | null => {
    if (!name.trim()) {
      return 'Please enter a voucher title.';
    }
    if (!hasPurchaseAmounts) {
      return 'Add at least one fixed amount or allow a custom amount.';
    }
    if (!customRangeValid) {
      return 'Enter a valid custom amount range (maximum must be at least the minimum).';
    }
    if (!reloadLimitValid) {
      return 'Maximum reload amount must be greater than £0.';
    }
    if (!shareLimitValid) {
      return 'Maximum number of people you can share with must be a whole number of at least 1.';
    }
    if (!isExpiryValid) {
      return 'Expiry date cannot be in the past.';
    }
    return null;
  };

  const scrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNext = () => {
    const error = validateStepOne();
    if (error) {
      toast.error(error);
      return;
    }
    setStep(2);
    scrollToTop();
  };

  const handleBack = () => {
    setStep(1);
    scrollToTop();
  };

  // Launch Payload handler
  const handleLaunch = async () => {
    const error = validateStepOne();
    if (error) {
      toast.error(error);
      return;
    }
    setIsSubmitting(true);
    try {
      const amountSummary = parsedFixedAmounts.length
        ? parsedFixedAmounts
            .map((amount) => `${CURRENCY}${amount}`)
            .join(', ')
        : `custom from ${CURRENCY}${minCustomAmount}`;

      let backgroundImage: string | undefined;
      if (backgroundFile) {
        const formData = new FormData();
        formData.append('file', backgroundFile);
        const response = await fetch('/api/upload/vouchers', {
          method: 'POST',
          body: formData,
        });
        if (!response.ok) {
          throw new Error('Background image upload failed.');
        }
        const uploaded = await response.json();
        backgroundImage = uploaded.secure_url;
      }

      const payload = {
        name: name.trim(),
        description: rules
          ? rules
          : `Spendable voucher — choose ${amountSummary}.`,
        voucherType,
        valueType: 'fixed',
        value: 0,
        fixedAmounts: parsedFixedAmounts,
        allowCustomAmount,
        minCustomAmount: allowCustomAmount
          ? Number(minCustomAmount)
          : undefined,
        maxCustomAmount: allowCustomAmount
          ? Number(maxCustomAmount)
          : undefined,
        allowReloading,
        allowGifting,
        allowSharing,
        maxReloadAmount: allowReloading
          ? Number(maxReloadAmount)
          : undefined,
        maxSharers: allowSharing ? Number(maxSharers) : undefined,
        backgroundImage,
        rules,
        expiryDate: expiryDate ? new Date(expiryDate).toISOString() : null,
        distributionChannels,
        status: 'active',
        isEnabled: true,
      };

      await addVoucherProduct(payload);
      toast.success('Voucher product submitted for admin approval.');
      router.push('/dashboard/vouchers');
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to publish voucher product.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const steps = [
    { id: 1, label: 'Details', shortLabel: 'Details', caption: 'Pricing & rules' },
    {
      id: 2,
      label: 'Preview & launch',
      shortLabel: 'Preview',
      caption: 'Review before going live',
    },
  ] as const;

  return (
    <RequireCapability resource="vouchers" checkLimit>
      <div className="min-h-full w-full bg-[#f8f9ff] px-3 py-4 text-[#0b1c30] sm:px-6 sm:py-6 lg:px-8">
        <div className="mx-auto w-full max-w-6xl space-y-5 pb-24 lg:pb-10">
          {/* Header */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (step > 1) handleBack();
                  else router.push('/dashboard/vouchers');
                }}
                aria-label="Go back"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-primary/30 hover:text-primary active:scale-95"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                  Voucher products
                </p>
                <h1 className="truncate text-lg font-black tracking-tight text-slate-900 sm:text-2xl">
                  Create voucher product
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => router.push('/dashboard/vouchers')}
              aria-label="Close"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:text-slate-900 active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          {/* Stepper */}
          <ol className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm">
            {steps.map((item) => {
              const isActive = step === item.id;
              const isComplete = step > item.id;
              return (
                <li key={item.id} aria-current={isActive ? 'step' : undefined}>
                  <div
                    className={cn(
                      'flex items-center gap-2.5 rounded-xl px-3 py-2.5 transition-colors',
                      isActive && 'bg-orange-50/80 ring-1 ring-orange-100',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-black',
                        isActive
                          ? 'bg-primary text-white shadow-sm'
                          : isComplete
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-400',
                      )}
                    >
                      {isComplete ? <Check className="h-3.5 w-3.5" /> : item.id}
                    </span>
                    <span className="min-w-0">
                      <span
                        className={cn(
                          'block truncate text-xs font-bold',
                          isActive ? 'text-slate-900' : 'text-slate-500',
                        )}
                      >
                        <span className="sm:hidden">{item.shortLabel}</span>
                        <span className="hidden sm:inline">{item.label}</span>
                      </span>
                      <span className="hidden truncate text-[10px] font-medium text-slate-400 sm:block">
                        {item.caption}
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>

          <AnimatePresence mode="wait">
            {/* STEP 1: VOUCHER DETAILS FORM */}
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-5"
              >
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
                  <div className="space-y-4 sm:space-y-5 lg:col-span-7 xl:col-span-8">
                    <div className="hidden sm:block">
                      <h2 className="text-lg font-black tracking-tight text-slate-900">
                        Voucher details
                      </h2>
                      <p className="mt-0.5 text-xs font-medium text-slate-500">
                        Configure pricing, rules and artwork for this voucher
                        template.
                      </p>
                    </div>

                    <SectionCard
                      icon={<FileText className="h-4 w-4" />}
                      title="Voucher essentials"
                      description="Title, artwork and redemption rules shown to customers."
                    >
                      <div>
                        <FieldLabel htmlFor="voucher-title">
                          Voucher title
                        </FieldLabel>
                        <input
                          id="voucher-title"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Summer welcome voucher"
                          className={fieldClass}
                        />
                        <p className="mt-1.5 text-[11px] font-medium text-slate-400">
                          Keep it short and descriptive.
                        </p>
                      </div>

                      <div>
                        <FieldLabel htmlFor="voucher-background">
                          Background image
                        </FieldLabel>
                        <div className="overflow-hidden rounded-2xl border border-dashed border-slate-300 bg-[#f8f9ff]">
                          {backgroundPreview ? (
                            <div className="relative">
                              <img
                                src={backgroundPreview}
                                alt="Voucher background preview"
                                className="h-32 w-full object-cover sm:h-36"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent" />
                              <label
                                htmlFor="voucher-background"
                                className="absolute bottom-2 right-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-bold text-slate-800 shadow-sm transition hover:bg-white"
                              >
                                <ImagePlus className="h-3.5 w-3.5" />
                                Change image
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  setBackgroundFile(null);
                                  setBackgroundPreview(null);
                                }}
                                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/60 text-white transition hover:bg-slate-900/80"
                                aria-label="Remove background image"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          ) : (
                            <label
                              htmlFor="voucher-background"
                              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 px-4 py-6 text-center transition hover:bg-orange-50/50"
                            >
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-primary shadow-sm">
                                <ImagePlus className="h-5 w-5" />
                              </span>
                              <span className="text-sm font-bold text-slate-700">
                                Upload background image
                              </span>
                              <span className="text-[11px] font-medium text-slate-400">
                                PNG, JPG or WEBP · crop it before uploading
                              </span>
                            </label>
                          )}
                          <input
                            id="voucher-background"
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={handleBackgroundChange}
                            disabled={isSubmitting}
                          />
                        </div>
                      </div>

                      <div>
                        <FieldLabel htmlFor="voucher-rules">
                          Description &amp; redemption rules
                        </FieldLabel>
                        <textarea
                          id="voucher-rules"
                          rows={4}
                          value={rules}
                          onChange={(e) => setRules(e.target.value)}
                          placeholder="e.g. Valid on order totals above £40. One voucher per order."
                          className={cn(fieldClass, 'resize-none')}
                        />
                        <p className="mt-1.5 text-[11px] font-medium text-slate-400">
                          Used as the voucher description and shown as its
                          redemption rules.
                        </p>
                      </div>
                    </SectionCard>

                    <SectionCard
                      icon={<Coins className="h-4 w-4" />}
                      title="Pricing"
                      description="Set the amounts customers can choose at checkout."
                    >
                      <div>
                        <FieldLabel htmlFor="fixed-amounts">
                          Fixed amounts
                        </FieldLabel>
                        {fixedAmounts.length > 0 ? (
                          <div className="mb-2 flex flex-wrap gap-2">
                            {fixedAmounts.map((amount) => (
                              <span
                                key={amount}
                                className="inline-flex items-center gap-1 rounded-full bg-orange-50 py-1 pl-3 pr-1 text-xs font-bold text-orange-800 ring-1 ring-orange-200/80"
                              >
                                {CURRENCY}
                                {amount}
                                <button
                                  type="button"
                                  onClick={() => removeFixedAmount(amount)}
                                  className="flex h-6 w-6 items-center justify-center rounded-full text-orange-700/70 transition-colors hover:bg-orange-200/70 hover:text-orange-900"
                                  aria-label={`Remove ${CURRENCY}${amount}`}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="mb-2 text-[11px] font-medium text-slate-400">
                            No fixed amounts yet — add one below.
                          </p>
                        )}
                        <div className="flex gap-2">
                          <input
                            id="fixed-amounts"
                            type="text"
                            inputMode="decimal"
                            value={fixedAmountInput}
                            onChange={handleFixedAmountChange}
                            onKeyDown={handleFixedAmountKeyDown}
                            onBlur={() => addFixedAmount()}
                            placeholder="Enter an amount"
                            className={cn(fieldClass, 'min-w-0 flex-1')}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => addFixedAmount()}
                            disabled={!fixedAmountInput.trim() || isSubmitting}
                            className="h-11 shrink-0 rounded-xl border-slate-200 px-4 text-sm font-bold text-slate-700"
                          >
                            Add
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <SwitchRow
                          id="allow-custom-amount"
                          label="Allow custom amount"
                          description="Customers can enter their own voucher value."
                          checked={allowCustomAmount}
                          onCheckedChange={setAllowCustomAmount}
                        />

                        {allowCustomAmount && (
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <FieldLabel htmlFor="min-custom-amount">
                                Minimum ({CURRENCY})
                              </FieldLabel>
                              <input
                                id="min-custom-amount"
                                type="number"
                                inputMode="decimal"
                                min="1"
                                value={minCustomAmount}
                                onChange={(e) =>
                                  setMinCustomAmount(e.target.value)
                                }
                                className={fieldClass}
                              />
                            </div>
                            <div>
                              <FieldLabel htmlFor="max-custom-amount">
                                Maximum ({CURRENCY})
                              </FieldLabel>
                              <input
                                id="max-custom-amount"
                                type="number"
                                inputMode="decimal"
                                min="1"
                                value={maxCustomAmount}
                                onChange={(e) =>
                                  setMaxCustomAmount(e.target.value)
                                }
                                className={fieldClass}
                              />
                            </div>
                          </div>
                        )}

                        {!hasPurchaseAmounts && (
                          <p className="text-xs font-semibold text-rose-600">
                            Add at least one fixed amount or enable a custom
                            amount.
                          </p>
                        )}
                      </div>
                    </SectionCard>

                    <SectionCard
                      icon={<SlidersHorizontal className="h-4 w-4" />}
                      title="Rules & options"
                      description="Control expiry, reloading and sharing."
                    >
                      <div>
                        <FieldLabel
                          htmlFor="expiry-date"
                          action={
                            expiryDate ? (
                              <button
                                type="button"
                                onClick={() => setExpiryDate('')}
                                className="text-[10px] font-bold uppercase tracking-wider text-slate-400 transition hover:text-slate-700"
                              >
                                Clear
                              </button>
                            ) : null
                          }
                        >
                          Expiry date
                        </FieldLabel>
                        <input
                          ref={expiryInputRef}
                          id="expiry-date"
                          type="date"
                          value={expiryDate}
                          min={todayISO}
                          onClick={handleExpiryClick}
                          onChange={(e) => {
                            const nextDate = e.target.value;
                            if (nextDate && nextDate < todayISO) {
                              toast.error(
                                'Expiry date cannot be in the past.',
                              );
                              setExpiryDate(todayISO);
                              return;
                            }
                            setExpiryDate(nextDate);
                          }}
                          className={fieldClass}
                        />
                        <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          <Clock className="h-3 w-3" />
                          Leave empty for a voucher that never expires.
                        </p>
                      </div>

                      <div className="space-y-3">
                        <SwitchRow
                          id="allow-reloading"
                          label="Allow reloading"
                          description="Buyers can top up this voucher later."
                          checked={allowReloading}
                          onCheckedChange={setAllowReloading}
                        />
                        {allowReloading && (
                          <div>
                            <FieldLabel htmlFor="max-reload-amount">
                              Maximum reload amount ({CURRENCY})
                            </FieldLabel>
                            <input
                              id="max-reload-amount"
                              type="number"
                              inputMode="decimal"
                              min="0.01"
                              step="0.01"
                              value={maxReloadAmount}
                              onChange={(e) =>
                                setMaxReloadAmount(e.target.value)
                              }
                              className={fieldClass}
                            />
                            <p className="mt-1.5 text-[11px] font-medium text-slate-400">
                              Maximum amount a buyer can add in one reload.
                            </p>
                          </div>
                        )}

                        <SwitchRow
                          id="allow-gifting"
                          label="Allow gifting"
                          description="Send the voucher to someone else."
                          checked={allowGifting}
                          onCheckedChange={setAllowGifting}
                        />

                        <SwitchRow
                          id="allow-sharing"
                          label="Allow sharing"
                          description="Buyers can invite friends who must accept first."
                          checked={allowSharing}
                          onCheckedChange={setAllowSharing}
                        />
                        {allowSharing && (
                          <div>
                            <FieldLabel htmlFor="max-sharers">
                              Maximum people to share with
                            </FieldLabel>
                            <input
                              id="max-sharers"
                              type="number"
                              inputMode="numeric"
                              min="1"
                              step="1"
                              value={maxSharers}
                              onChange={(e) => setMaxSharers(e.target.value)}
                              className={fieldClass}
                            />
                            <p className="mt-1.5 text-[11px] font-medium text-slate-400">
                              Maximum number of friends a buyer can invite to
                              share this voucher.
                            </p>
                          </div>
                        )}
                      </div>
                    </SectionCard>
                  </div>

                  {/* Live preview */}
                  <aside className="lg:col-span-5 xl:col-span-4">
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

                      <VoucherCardPreviewView values={previewValues} />

                      <p className="mt-4 text-center text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                        Customer wallet &amp; marketplace card
                      </p>

                      <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
                        <div className="rounded-xl bg-[#f8f9ff] p-3">
                          <dt className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            Validity
                          </dt>
                          <dd className="mt-0.5 truncate text-xs font-bold text-slate-800">
                            {expiryDate
                              ? formatDisplayDate(expiryDate)
                              : 'No expiry'}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-[#f8f9ff] p-3">
                          <dt className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            Channels
                          </dt>
                          <dd className="mt-0.5 truncate text-xs font-bold text-slate-800">
                            Storefront + 2
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </aside>
                </div>

                {/* Step 1 actions */}
                <div className="flex flex-col-reverse gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.push('/dashboard/vouchers')}
                    className="h-11 w-full rounded-full border-slate-200 px-6 text-sm font-bold text-slate-600 sm:w-auto"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    onClick={handleNext}
                    className="h-11 w-full rounded-full bg-primary px-6 text-sm font-bold text-white shadow-md shadow-orange-500/20 hover:bg-primary/90 sm:w-auto"
                  >
                    Continue to preview
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </motion.div>
            )}

            {/* STEP 2: PREVIEW & ACTIVATE */}
            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-5"
              >
                <div>
                  <h2 className="text-lg font-black tracking-tight text-slate-900 sm:text-xl">
                    Preview &amp; launch
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    Review how your voucher appears across storefront surfaces
                    before going live.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
                  {/* Review summary */}
                  <div className="space-y-4 lg:col-span-5">
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                            Review
                          </p>
                          <h3 className="mt-0.5 text-base font-black text-slate-900">
                            Ready to launch?
                          </h3>
                        </div>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                          Draft
                        </span>
                      </div>

                      <dl className="mt-4 space-y-2.5">
                        <SummaryRow
                          label="Title"
                          value={name.trim() || 'Untitled voucher'}
                        />
                        <SummaryRow label="Amounts" value={amountLabel} />
                        <SummaryRow
                          label="Expiry"
                          value={
                            expiryDate
                              ? formatDisplayDate(expiryDate)
                              : 'Never expires'
                          }
                        />
                        <SummaryRow
                          label="Reloading"
                          value={
                            allowReloading
                              ? `Up to ${CURRENCY}${maxReloadAmount}`
                              : 'Off'
                          }
                        />
                        <SummaryRow
                          label="Gifting"
                          value={allowGifting ? 'Allowed' : 'Off'}
                        />
                        <SummaryRow
                          label="Sharing"
                          value={
                            allowSharing
                              ? `Up to ${maxSharers} people`
                              : 'Off'
                          }
                        />
                      </dl>

                      {rules ? (
                        <div className="mt-4 rounded-xl bg-[#f8f9ff] p-3">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Rules
                          </p>
                          <p className="mt-1 line-clamp-4 whitespace-pre-line text-xs font-medium leading-relaxed text-slate-600">
                            {rules}
                          </p>
                        </div>
                      ) : null}

                      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-orange-200/70 bg-orange-50/70 p-3 text-[#7b2f00]">
                        <Info className="mt-0.5 h-4 w-4 shrink-0" />
                        <p className="text-[11px] font-medium leading-relaxed">
                          Your voucher is submitted for admin approval. Once
                          live, details and value types can&apos;t be changed
                          to protect existing wallets.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Previews */}
                  <div className="lg:col-span-7">
                    <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                      <div className="mb-4">
                        <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-700">
                          Customer preview
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                          Switch between the mobile wallet and storefront
                          poster layouts.
                        </p>
                      </div>

                      <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                        <button
                          type="button"
                          onClick={() => setPreviewView('mobile')}
                          aria-pressed={previewView === 'mobile'}
                          className={cn(
                            'flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-2.5 text-[11px] font-bold transition-all sm:px-3 sm:text-xs',
                            previewView === 'mobile'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-500 hover:text-slate-700',
                          )}
                        >
                          <Smartphone className="h-3.5 w-3.5 shrink-0" />
                          Mobile wallet
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewView('poster')}
                          aria-pressed={previewView === 'poster'}
                          className={cn(
                            'flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-2.5 text-[11px] font-bold transition-all sm:px-3 sm:text-xs',
                            previewView === 'poster'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-500 hover:text-slate-700',
                          )}
                        >
                          <Layers className="h-3.5 w-3.5" />
                          Storefront poster
                        </button>
                      </div>

                      {previewView === 'mobile' ? (
                        <MobileWalletPreview
                          values={previewValues}
                          amountLabel={amountLabel}
                          rules={rules}
                        />
                      ) : (
                        <PosterPreview
                          values={previewValues}
                          amountLabel={amountLabel}
                          rules={rules}
                          backgroundPreview={backgroundPreview}
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Step 2 actions */}
                <div className="flex flex-col-reverse gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleBack}
                    disabled={isSubmitting}
                    className="h-11 w-full rounded-full border-slate-200 px-6 text-sm font-bold text-slate-600 sm:w-auto"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to details
                  </Button>
                  <Button
                    type="button"
                    onClick={handleLaunch}
                    disabled={isSubmitting}
                    loading={isSubmitting}
                    className="h-11 w-full rounded-full bg-primary px-6 text-sm font-bold text-white shadow-md shadow-orange-500/20 hover:bg-primary/90 sm:w-auto"
                  >
                    <Rocket className="h-4 w-4" />
                    {isSubmitting ? 'Launching…' : 'Launch voucher campaign'}
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </RequireCapability>
  );
}
