'use client';

import React, { useState } from 'react';
import { Controller, UseFormReturn } from 'react-hook-form';
import { CreateVoucherProductDto } from '@/service/vouchers/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertCircle,
  Coins,
  Eye,
  FileText,
  ImagePlus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useImageCrop } from '@/components/media/ImageCropProvider';
import { fileListFromFile } from '@/lib/image-crop';
import { cn, CURRENCY } from '@/lib/utils';
import { useVoucherImagePreview } from './VoucherCardPreview';

type VoucherProductFormData = CreateVoucherProductDto;

interface VoucherProductFormProps {
  form: UseFormReturn<VoucherProductFormData>;
  isSubmitting?: boolean;
  onCancel?: () => void;
}

const fieldClass =
  'h-11 rounded-xl border-slate-200 bg-[#f8f9ff] px-3.5 text-base text-slate-900 shadow-none transition-colors placeholder:text-slate-400 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 sm:text-sm';

const textareaClass =
  'min-h-[96px] rounded-xl border-slate-200 bg-[#f8f9ff] px-3.5 py-3 text-base leading-relaxed text-slate-900 shadow-none transition-colors placeholder:text-slate-400 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 sm:text-sm';

const selectClass =
  'h-11 w-full rounded-xl border-slate-200 bg-[#f8f9ff] px-3.5 text-base text-slate-900 shadow-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 sm:text-sm';

const toOptionalNumber = (value: unknown) => {
  if (value === '' || value === null || value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

function FormSection({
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

function FieldLabel({
  htmlFor,
  children,
  hint,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <Label
        htmlFor={htmlFor}
        className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600"
      >
        {children}
      </Label>
      {hint ? (
        <span className="text-[10px] font-semibold text-slate-400">{hint}</span>
      ) : null}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-rose-600">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      {message}
    </p>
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
      <Label
        htmlFor={id}
        className="min-w-0 flex-1 cursor-pointer flex-col items-start gap-1"
      >
        <span className="text-sm font-bold leading-tight text-slate-800">
          {label}
        </span>
        {description ? (
          <span className="text-[11px] font-medium leading-snug text-slate-500">
            {description}
          </span>
        ) : null}
      </Label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="shrink-0 data-[state=checked]:bg-primary"
      />
    </div>
  );
}

export const VoucherProductForm: React.FC<VoucherProductFormProps> = ({
  form,
  isSubmitting,
  onCancel,
}) => {
  const { cropImage } = useImageCrop();
  const [fixedAmountInput, setFixedAmountInput] = useState('');
  const {
    register,
    control,
    setValue,
    getValues,
    watch,
    formState: { errors, isSubmitting: formIsSubmitting },
  } = form;

  const id = watch('id');
  const fixedAmounts = watch('fixedAmounts') || [];
  const allowCustomAmount = Boolean(watch('allowCustomAmount'));
  const allowReloading = Boolean(watch('allowReloading'));
  const allowSharing = Boolean(watch('allowSharing'));
  const backgroundValue = watch('backgroundImage');
  const backgroundPreview = useVoucherImagePreview(backgroundValue);

  const addFixedAmount = (raw?: string) => {
    const candidate = (raw ?? fixedAmountInput).trim();
    if (!candidate) return;
    const value = Number(candidate);
    if (!Number.isFinite(value) || value <= 0) {
      setFixedAmountInput('');
      return;
    }
    if (!fixedAmounts.includes(value)) {
      setValue('fixedAmounts', [...fixedAmounts, value], {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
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

  const removeFixedAmount = (amountToRemove: number) => {
    setValue(
      'fixedAmounts',
      fixedAmounts.filter((amount) => amount !== amountToRemove),
      { shouldDirty: true, shouldValidate: true },
    );
  };

  const handleBackgroundChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      return;
    }
    const prepared = await cropImage(file, {
      showAspectOptions: true,
      title: 'Crop voucher background',
      description: 'Choose a ratio or keep the full image.',
      maxDimension: 2400,
    });
    if (!prepared) return;
    setValue('backgroundImage', fileListFromFile(prepared) ?? prepared, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const isBusy = Boolean(isSubmitting || formIsSubmitting);

  return (
    <div className="space-y-4 sm:space-y-5">
      <input type="hidden" {...register('id')} />

      <FormSection
        icon={<FileText className="h-4 w-4" />}
        title="Product details"
        description="Name, description and artwork shown to customers."
      >
        <div>
          <FieldLabel htmlFor="name">Name</FieldLabel>
          <Input
            id="name"
            {...register('name', {
              validate: (value) =>
                value?.trim() ? true : 'Name is required',
            })}
            placeholder="e.g. Summer Sale Voucher"
            className={fieldClass}
            aria-invalid={Boolean(errors.name)}
          />
          <FieldError message={errors.name?.message} />
        </div>

        <div>
          <FieldLabel htmlFor="description" hint="Optional">
            Description
          </FieldLabel>
          <Textarea
            id="description"
            rows={3}
            {...register('description')}
            placeholder="A brief description of what this voucher offers."
            className={textareaClass}
          />
        </div>

        <div>
          <FieldLabel htmlFor="backgroundImage">Background image</FieldLabel>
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
                  htmlFor="backgroundImage"
                  className="absolute bottom-2 right-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-bold text-slate-800 shadow-sm transition hover:bg-white"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  Change image
                </label>
              </div>
            ) : (
              <label
                htmlFor="backgroundImage"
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
              id="backgroundImage"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handleBackgroundChange}
              disabled={isBusy}
            />
          </div>
          <p className="mt-1.5 text-[11px] font-medium text-slate-400">
            Shown behind the voucher card in customer wallets and the
            marketplace.
          </p>
        </div>

        <Controller
          name="textColor"
          control={control}
          render={({ field }) => {
            const colorValue =
              typeof field.value === 'string' &&
              /^#[0-9a-f]{6}$/i.test(field.value)
                ? field.value
                : '#0f172a';
            return (
              <div>
                <FieldLabel htmlFor="textColor">Text color</FieldLabel>
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-[#f8f9ff] p-2">
                  <input
                    id="textColor"
                    type="color"
                    value={colorValue}
                    onChange={(e) => field.onChange(e.target.value)}
                    className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800">
                      {field.value || colorValue}
                    </p>
                    <p className="text-[11px] font-medium text-slate-400">
                      Used for the voucher heading text.
                    </p>
                  </div>
                </div>
              </div>
            );
          }}
        />
      </FormSection>

      <FormSection
        icon={<Coins className="h-4 w-4" />}
        title="Pricing & rewards"
        description="Choose the amounts customers can buy and optional bonuses."
      >
        <div>
          <FieldLabel htmlFor="fixedAmounts">Fixed amounts</FieldLabel>
          {fixedAmounts.length > 0 ? (
            <div className="mb-2 flex flex-wrap gap-2">
              <AnimatePresence initial={false}>
                {fixedAmounts.map((amount) => (
                  <motion.span
                    key={amount}
                    layout
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    transition={{ duration: 0.15 }}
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
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
          ) : (
            <p className="mb-2 text-[11px] font-medium text-slate-400">
              No fixed amounts yet — add one below.
            </p>
          )}
          <div className="flex gap-2">
            <Input
              id="fixedAmounts"
              inputMode="decimal"
              value={fixedAmountInput}
              onChange={(e) => setFixedAmountInput(e.target.value)}
              onKeyDown={handleFixedAmountKeyDown}
              onBlur={() => addFixedAmount()}
              placeholder="Enter an amount"
              className={cn(fieldClass, 'flex-1')}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => addFixedAmount()}
              disabled={!fixedAmountInput.trim()}
              className="h-11 shrink-0 rounded-xl border-slate-200 px-4 text-sm font-bold text-slate-700"
            >
              Add
            </Button>
          </div>
          <FieldError message={errors.fixedAmounts?.message} />
        </div>

        <Controller
          name="allowCustomAmount"
          control={control}
          render={({ field }) => (
            <SwitchRow
              id="allowCustomAmount"
              label="Allow custom amount"
              description="Let customers choose their own voucher value."
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
            />
          )}
        />

        {allowCustomAmount && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="minCustomAmount">
                Min amount ({CURRENCY})
              </FieldLabel>
              <Input
                id="minCustomAmount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="10"
                {...register('minCustomAmount', {
                  setValueAs: toOptionalNumber,
                  validate: (value) =>
                    value === undefined
                      ? 'Min amount is required'
                      : Number(value) > 0
                        ? true
                        : 'Enter an amount above 0',
                })}
                className={fieldClass}
                aria-invalid={Boolean(errors.minCustomAmount)}
              />
              <FieldError message={errors.minCustomAmount?.message} />
            </div>
            <div>
              <FieldLabel htmlFor="maxCustomAmount">
                Max amount ({CURRENCY})
              </FieldLabel>
              <Input
                id="maxCustomAmount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="500"
                {...register('maxCustomAmount', {
                  setValueAs: toOptionalNumber,
                  validate: (value) => {
                    if (value === undefined) return 'Max amount is required';
                    if (Number(value) <= 0) return 'Enter an amount above 0';
                    const min = Number(getValues('minCustomAmount') || 0);
                    if (Number(value) < min) {
                      return 'Must be at least the minimum';
                    }
                    return true;
                  },
                })}
                className={fieldClass}
                aria-invalid={Boolean(errors.maxCustomAmount)}
              />
              <FieldError message={errors.maxCustomAmount?.message} />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <FieldLabel htmlFor="bonusThreshold">Bonus threshold</FieldLabel>
            <Input
              id="bonusThreshold"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="Optional"
              {...register('bonusThreshold', {
                setValueAs: toOptionalNumber,
              })}
              className={fieldClass}
            />
            <FieldError message={errors.bonusThreshold?.message} />
          </div>
          <div>
            <FieldLabel htmlFor="bonusAmount">Bonus amount</FieldLabel>
            <Input
              id="bonusAmount"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="Optional"
              {...register('bonusAmount', { setValueAs: toOptionalNumber })}
              className={fieldClass}
            />
            <FieldError message={errors.bonusAmount?.message} />
          </div>
        </div>
        <p className="-mt-1 text-[11px] font-medium leading-snug text-slate-400">
          When a customer spends at least the threshold on a single voucher,
          the bonus amount is added to their balance.
        </p>
      </FormSection>

      <FormSection
        icon={<SlidersHorizontal className="h-4 w-4" />}
        title="Rules & redemption"
        description="Control how and where the voucher can be used."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="usage">Usage</FieldLabel>
            <Controller
              name="usage"
              control={control}
              render={({ field }) => (
                <Select
                  onValueChange={field.onChange}
                  value={field.value || 'both'}
                >
                  <SelectTrigger id="usage" className={selectClass}>
                    <SelectValue placeholder="Select usage type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="both">Online & in-store</SelectItem>
                    <SelectItem value="online_only">Online only</SelectItem>
                    <SelectItem value="instore_only">In-store only</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div>
            <FieldLabel htmlFor="expiryDays" hint="Optional">
              Expiry in days
            </FieldLabel>
            <Input
              id="expiryDays"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              placeholder="e.g. 30"
              {...register('expiryDays', {
                setValueAs: toOptionalNumber,
                validate: (value) =>
                  value === undefined || Number(value) >= 1
                    ? true
                    : 'Must be at least 1 day',
              })}
              className={fieldClass}
              aria-invalid={Boolean(errors.expiryDays)}
            />
            <FieldError message={errors.expiryDays?.message} />
          </div>
        </div>

        <Controller
          name="allowPartialRedemption"
          control={control}
          render={({ field }) => (
            <SwitchRow
              id="allowPartialRedemption"
              label="Allow partial redemption"
              description="Customers can spend the balance in more than one visit."
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
            />
          )}
        />

        <Controller
          name="allowReloading"
          control={control}
          render={({ field }) => (
            <SwitchRow
              id="allowReloading"
              label="Allow reloading"
              description="Buyers can top up this voucher later."
              checked={Boolean(field.value)}
              onCheckedChange={(checked) => {
                field.onChange(checked);
                if (checked && !getValues('maxReloadAmount')) {
                  setValue('maxReloadAmount', 500);
                }
              }}
            />
          )}
        />

        {allowReloading && (
          <div>
            <FieldLabel htmlFor="maxReloadAmount">
              Maximum reload amount ({CURRENCY})
            </FieldLabel>
            <Controller
              name="maxReloadAmount"
              control={control}
              rules={{
                validate: (value) =>
                  value === undefined ||
                  value === null ||
                  Number(value) > 0 ||
                  'Must be greater than 0',
              }}
              render={({ field }) => (
                <Input
                  id="maxReloadAmount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  placeholder="500"
                  value={field.value ?? ''}
                  onChange={(e) =>
                    field.onChange(
                      e.target.value === ''
                        ? undefined
                        : Number(e.target.value),
                    )
                  }
                  className={fieldClass}
                  aria-invalid={Boolean(errors.maxReloadAmount)}
                />
              )}
            />
            <p className="mt-1.5 text-[11px] font-medium text-slate-400">
              Maximum amount a customer can add in a single reload.
            </p>
            <FieldError message={errors.maxReloadAmount?.message} />
          </div>
        )}

        <Controller
          name="allowGifting"
          control={control}
          render={({ field }) => (
            <SwitchRow
              id="allowGifting"
              label="Allow gifting to someone else"
              description="Buyers can send the voucher to another person."
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
            />
          )}
        />

        <Controller
          name="allowSharing"
          control={control}
          render={({ field }) => (
            <SwitchRow
              id="allowSharing"
              label="Allow sharing with friends"
              description="Buyers can invite friends who must accept first."
              checked={Boolean(field.value)}
              onCheckedChange={(checked) => {
                field.onChange(checked);
                if (checked && !getValues('maxSharers')) {
                  setValue('maxSharers', 3);
                }
              }}
            />
          )}
        />

        {allowSharing && (
          <div>
            <FieldLabel htmlFor="maxSharers">
              Maximum people to share with
            </FieldLabel>
            <Controller
              name="maxSharers"
              control={control}
              rules={{
                validate: (value) =>
                  value === undefined ||
                  value === null ||
                  (Number.isInteger(Number(value)) && Number(value) >= 1) ||
                  'Enter a whole number of at least 1',
              }}
              render={({ field }) => (
                <Input
                  id="maxSharers"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  placeholder="3"
                  value={field.value ?? ''}
                  onChange={(e) =>
                    field.onChange(
                      e.target.value === ''
                        ? undefined
                        : Number(e.target.value),
                    )
                  }
                  className={fieldClass}
                  aria-invalid={Boolean(errors.maxSharers)}
                />
              )}
            />
            <p className="mt-1.5 text-[11px] font-medium text-slate-400">
              Maximum number of friends a buyer can invite to share this
              voucher.
            </p>
            <FieldError message={errors.maxSharers?.message} />
          </div>
        )}
      </FormSection>

      <FormSection
        icon={<Eye className="h-4 w-4" />}
        title="Visibility"
        description="Choose whether customers can buy this voucher right now."
      >
        <Controller
          name="isEnabled"
          control={control}
          render={({ field }) => (
            <SwitchRow
              id="isEnabled"
              label="Enable product for purchase"
              description="Visible and purchasable on your storefront and marketplace."
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
            />
          )}
        />
      </FormSection>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isBusy}
            className="h-11 w-full rounded-full border-slate-200 px-6 text-sm font-bold text-slate-600 sm:w-auto"
          >
            Cancel
          </Button>
        ) : null}
        <Button
          type="submit"
          disabled={isBusy}
          loading={isBusy}
          className="h-11 w-full rounded-full bg-primary px-6 text-sm font-bold text-white shadow-md shadow-orange-500/20 hover:bg-primary/90 sm:w-auto"
        >
          {isBusy ? 'Saving...' : id ? 'Save changes' : 'Create product'}
        </Button>
      </div>
    </div>
  );
};
