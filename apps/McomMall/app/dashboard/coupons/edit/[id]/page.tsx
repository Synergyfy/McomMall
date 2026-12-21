'use client';

import * as React from 'react';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  FileText,
  Tag,
  HelpCircle,
  ArrowRight,
  CheckCircle,
  ChevronRight,
  CalendarIcon,
  UploadCloud,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import {
  useGetCoupon,
  useEditCoupon,
} from '@/service/coupons/hook';
import { UpdateCouponDto, DiscountType, CouponSourceType } from '@/service/coupons/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useGetUserListings } from '@/service/listings/hook';
import { pickCentralBusiness } from '@/lib/central-business';
import {
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { useImageCrop } from '@/components/media/ImageCropProvider';
import { CouponFormPreview } from '@/components/coupons/CouponFormPreview';

interface FormData {
  title: string;
  code: string;
  description: string;
  discountType: DiscountType | '';
  discountValue: string;
  expiresAt: string;
  usageLimit: string;
  perUserLimit: string;
  businessId: string;
  backgroundImageUrl: string;
  individualUseOnly: boolean;
  minSpend: string;
  maxSpend: string;
  allowedEmails: string;
}

interface FormErrors {
  title?: string;
  code?: string;
  discountType?: string;
  discountValue?: string;
  expiresAt?: string;
  businessId?: string;
  minSpend?: string;
  maxSpend?: string;
  allowedEmails?: string;
  usageLimit?: string;
  perUserLimit?: string;
}

function EditCouponPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const { coupon, isLoading: isLoadingCoupon } = useGetCoupon(id);
  const { data: listings } = useGetUserListings();
  const editCoupon = useEditCoupon();
  const { cropImage } = useImageCrop();

  const [formData, setFormData] = useState<FormData | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [backgroundPreview, setBackgroundPreview] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const businessName = pickCentralBusiness(listings?.data)?.businessName;

  useEffect(() => {
    if (coupon && !formData) {
      setFormData({
        title: coupon.title,
        code: coupon.code,
        description: coupon.description || '',
        discountType: coupon.discountType as DiscountType,
        discountValue: coupon.discountValue.toString(),
        expiresAt: coupon.expiresAt ? new Date(coupon.expiresAt).toISOString() : '',
        usageLimit: coupon.usageLimit?.toString() || '',
        perUserLimit: coupon.perUserLimit?.toString() || '1',
        businessId: coupon.business?.id || '',
        backgroundImageUrl: coupon.backgroundImageUrl || '',
        individualUseOnly: Boolean(coupon.individualUseOnly),
        minSpend:
          coupon.minSpend != null ? String(coupon.minSpend) : '',
        maxSpend:
          coupon.maxSpend != null ? String(coupon.maxSpend) : '',
        allowedEmails: Array.isArray(coupon.allowedEmails)
          ? coupon.allowedEmails.join('\n')
          : '',
      });
    }
  }, [coupon, formData]);

  useEffect(() => {
    if (!backgroundFile) {
      setBackgroundPreview(null);
      return;
    }
    const url = URL.createObjectURL(backgroundFile);
    setBackgroundPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [backgroundFile]);

  const handleBackgroundFile = async (file: File | null) => {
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
  };

  const handleRemoveBackground = () => {
    setBackgroundFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setFormData(prev =>
      prev ? { ...prev, backgroundImageUrl: '' } : prev
    );
  };

  // Attach the coupon to the user's single MCOM Central business.
  useEffect(() => {
    const business = pickCentralBusiness(listings?.data);
    if (business && formData && !formData.businessId) {
      setFormData(prev => (prev ? { ...prev, businessId: business.id } : prev));
    }
  }, [listings, formData]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData(prev => (prev ? { ...prev, [name]: value } : null));
    if (errors[name as keyof FormErrors]) {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  const handleSelectChange = (name: keyof FormData, value: string) => {
    setFormData(prev => (prev ? { ...prev, [name]: value } : null));
    if (errors[name as keyof FormErrors]) {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  const handleSwitchChange = (checked: boolean) => {
    setFormData(prev =>
      prev ? { ...prev, individualUseOnly: checked } : prev
    );
  };

  const validateForm = (): FormErrors => {
    const newErrors: FormErrors = {};
    if (!formData) return {};
    if (!formData.title.trim()) {
      newErrors.title = 'Title is required.';
    }
    if (!formData.code.trim()) {
      newErrors.code = 'Coupon code is required.';
    }
    if (!formData.discountType) {
      newErrors.discountType = 'Discount type is required.';
    }
    if (!formData.discountValue || parseFloat(formData.discountValue) <= 0) {
      newErrors.discountValue = 'Discount value must be greater than 0.';
    } else if (
      formData.discountType === DiscountType.PERCENTAGE &&
      parseFloat(formData.discountValue) > 100
    ) {
      newErrors.discountValue = 'Percentage discount cannot exceed 100%.';
    }
    if (!formData.expiresAt) {
      newErrors.expiresAt = 'Expiry date is required.';
    } else if (new Date(formData.expiresAt) <= new Date()) {
      newErrors.expiresAt = 'Expiry date must be in the future.';
    }
    if (!formData.businessId) {
      newErrors.businessId = 'Your MCOM Central business is required.';
    }
    const minSpend = formData.minSpend ? Number(formData.minSpend) : null;
    const maxSpend = formData.maxSpend ? Number(formData.maxSpend) : null;
    if (
      formData.minSpend &&
      (!Number.isFinite(minSpend) || (minSpend as number) < 0)
    ) {
      newErrors.minSpend = 'Enter a valid minimum spend.';
    }
    if (
      formData.maxSpend &&
      (!Number.isFinite(maxSpend) || (maxSpend as number) < 0)
    ) {
      newErrors.maxSpend = 'Enter a valid maximum spend.';
    }
    if (
      minSpend != null &&
      maxSpend != null &&
      Number.isFinite(minSpend) &&
      Number.isFinite(maxSpend) &&
      maxSpend < minSpend
    ) {
      newErrors.maxSpend = 'Maximum spend must be at least the minimum spend.';
    }
    if (formData.allowedEmails.trim()) {
      const emails = formData.allowedEmails
        .split(/[,\n]/)
        .map(email => email.trim())
        .filter(Boolean);
      if (emails.some(email => !/^\S+@\S+\.\S+$/.test(email))) {
        newErrors.allowedEmails =
          'Enter valid email addresses separated by commas or new lines.';
      }
    }
    if (
      formData.usageLimit &&
      (!Number.isInteger(Number(formData.usageLimit)) ||
        Number(formData.usageLimit) <= 0)
    ) {
      newErrors.usageLimit = 'Usage limit must be a whole number greater than 0.';
    }
    if (
      formData.perUserLimit &&
      (!Number.isInteger(Number(formData.perUserLimit)) ||
        Number(formData.perUserLimit) <= 0)
    ) {
      newErrors.perUserLimit =
        'Per-user limit must be a whole number greater than 0.';
    }
    return newErrors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData) return;

    const validationErrors = validateForm();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length === 0) {
      setIsSubmitting(true);
      try {
        let backgroundImageUrl = formData.backgroundImageUrl || '';
        if (backgroundFile) {
          const uploadData = new FormData();
          uploadData.append('file', backgroundFile);
          const uploadResponse = await fetch('/api/upload/coupons', {
            method: 'POST',
            body: uploadData,
          });
          if (!uploadResponse.ok) {
            throw new Error('Background image upload failed. Please try again.');
          }
          const uploaded = await uploadResponse.json();
          backgroundImageUrl = uploaded.secure_url;
        }
        const couponData: UpdateCouponDto = {
          title: formData.title,
          description: formData.description,
          code: formData.code.toUpperCase(),
          discountType: formData.discountType as DiscountType,
          discountValue: parseFloat(formData.discountValue),
          expiresAt: formData.expiresAt,
          usageLimit: formData.usageLimit ? parseInt(formData.usageLimit) : undefined,
          perUserLimit: formData.perUserLimit ? parseInt(formData.perUserLimit) : 1,
          businessId: formData.businessId,
          sourceType: CouponSourceType.BUSINESS,
          backgroundImageUrl,
          individualUseOnly: formData.individualUseOnly,
          minSpend: formData.minSpend ? parseFloat(formData.minSpend) : undefined,
          maxSpend: formData.maxSpend ? parseFloat(formData.maxSpend) : undefined,
          allowedEmails: formData.allowedEmails.trim()
            ? formData.allowedEmails
                .split(/[,\n]/)
                .map(email => email.trim())
                .filter(Boolean)
            : undefined,
        };
        await editCoupon(id, couponData);
        setIsSuccess(true);
      } catch (error) {
        console.error('Failed to update coupon:', error);
        toast.error(
          error instanceof Error
            ? error.message
            : 'Failed to update coupon. Please try again.'
        );
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  if (isLoadingCoupon) {
    return <div>Loading coupon data...</div>;
  }

  if (!formData) {
    return <div>Coupon not found or data could not be loaded.</div>;
  }

  return (
    <div className="bg-gray-50/50 min-h-screen p-4 sm:p-6 md:p-8">
      <div className="max-w-4xl mx-auto">
        <header className="mb-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center sm:justify-between">
            <h1 className="text-4xl font-bold text-gray-800 mb-2 sm:mb-0">
              Edit Coupon
            </h1>
            <div className="text-base text-gray-500 flex items-center space-x-1">
              <span>Home</span>
              <ChevronRight className="h-4 w-4" />
              <span className="text-gray-700">Dashboard</span>
              <ChevronRight className="h-4 w-4" />
              <span className="text-gray-700">Coupons</span>
            </div>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* General Coupon Settings */}
          <Card>
            <CardHeader>
              <h2 className="text-xl font-semibold text-gray-700 flex items-center">
                <FileText className="h-6 w-6 mr-3 text-gray-500" />
                General Coupon Settings
              </h2>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-2">
                <Label htmlFor="title">Coupon Title</Label>
                <Input
                  id="title"
                  name="title"
                  placeholder="e.g. Winter Sale"
                  value={formData.title}
                  onChange={handleInputChange}
                />
                {errors.title && (
                  <p className="text-sm text-red-600 mt-1">{errors.title}</p>
                )}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="code">Coupon code</Label>
                <Input
                  id="code"
                  name="code"
                  placeholder="e.g. WINTER26"
                  className="uppercase"
                  value={formData.code}
                  onChange={handleInputChange}
                />
                {errors.code && (
                  <p className="text-sm text-red-600 mt-1">{errors.code}</p>
                )}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="description">Coupon Description</Label>
                <Textarea
                  id="description"
                  name="description"
                  placeholder="Description (optional)"
                  value={formData.description}
                  onChange={handleInputChange}
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2 md:items-start">
                <div className="grid gap-2">
                  <Label>Coupon Background</Label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png, image/jpeg, image/gif"
                    className="hidden"
                    onChange={e => {
                      handleBackgroundFile(e.target.files?.[0] ?? null);
                      e.target.value = '';
                    }}
                  />
                  {backgroundPreview || formData.backgroundImageUrl ? (
                    <div className="relative overflow-hidden rounded-lg border-2 border-dashed border-gray-300">
                      <img
                        src={backgroundPreview || formData.backgroundImageUrl}
                        alt="Coupon background preview"
                        className="h-36 w-full object-cover"
                      />
                      <div className="absolute right-2 top-2 flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          Change
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="secondary"
                          onClick={handleRemoveBackground}
                          aria-label="Remove background image"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex min-h-[144px] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 p-6 text-center text-gray-500 transition-colors hover:border-gray-400"
                    >
                      <UploadCloud className="h-10 w-10 text-gray-400" />
                      <span className="text-sm font-medium">
                        Click to upload a background image
                      </span>
                      <span className="text-xs">PNG, JPG or GIF</span>
                    </button>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label>Live preview</Label>
                  <CouponFormPreview
                    title={formData.title}
                    code={formData.code}
                    description={formData.description}
                    discountType={formData.discountType || undefined}
                    discountValue={formData.discountValue}
                    expiresAt={formData.expiresAt}
                    backgroundImage={
                      backgroundPreview || formData.backgroundImageUrl || null
                    }
                    minSpend={formData.minSpend}
                    maxSpend={formData.maxSpend}
                    individualUseOnly={formData.individualUseOnly}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="grid gap-2">
                  <Label htmlFor="discountType">Discount type</Label>
                  <Select
                    name="discountType"
                    value={formData.discountType}
                    onValueChange={value =>
                      handleSelectChange('discountType', value)
                    }
                  >
                    <SelectTrigger className="h-12 text-base">
                      <SelectValue placeholder="Select a type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={DiscountType.PERCENTAGE}>
                        Percentage discount
                      </SelectItem>
                      <SelectItem value={DiscountType.FIXED}>Fixed cart discount</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.discountType && (
                    <p className="text-sm text-red-600 mt-1">
                      {errors.discountType}
                    </p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="discountValue">Discount value</Label>
                  <Input
                    id="discountValue"
                    name="discountValue"
                    type="number"
                    value={formData.discountValue}
                    onChange={e => {
                      if (formData.discountType === DiscountType.PERCENTAGE) {
                        const value = Math.max(
                          0,
                          Math.min(100, Number(e.target.value))
                        );
                        setFormData(prev =>
                          prev ? { ...prev, discountValue: value.toString() } : prev
                        );
                        if (errors.discountValue) {
                          setErrors(prev => ({ ...prev, discountValue: undefined }));
                        }
                      } else {
                        handleInputChange(e);
                      }
                    }}
                  />
                  {errors.discountValue && (
                    <p className="text-sm text-red-600 mt-1">
                      {errors.discountValue}
                    </p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="expiresAt">Coupon expiry date</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant={'outline'}
                        className={cn(
                          'w-full justify-start text-left font-normal h-12',
                          !formData.expiresAt && 'text-muted-foreground'
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {formData.expiresAt ? (
                          format(new Date(formData.expiresAt), 'PPP p')
                        ) : (
                          <span>Pick a date</span>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={
                          formData.expiresAt
                            ? new Date(formData.expiresAt)
                            : undefined
                        }
                        onSelect={date => {
                          const newDate = date ? new Date(date) : new Date();
                          const oldDate = formData.expiresAt
                            ? new Date(formData.expiresAt)
                            : new Date();
                          newDate.setHours(oldDate.getHours());
                          newDate.setMinutes(oldDate.getMinutes());
                          handleSelectChange(
                            'expiresAt',
                            newDate.toISOString()
                          );
                        }}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  {errors.expiresAt && (
                    <p className="text-sm text-red-600 mt-1">
                      {errors.expiresAt}
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Usage Restrictions */}
          <Card>
            <CardHeader>
              <h2 className="text-xl font-semibold text-gray-700 flex items-center">
                <Tag className="h-6 w-6 mr-3 text-gray-500" />
                Usage restrictions
              </h2>
              <p className="text-sm text-gray-500">
                Set rules for how this coupon can be used.
              </p>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <div className="grid gap-2">
                  <Label>Listing</Label>
                  <div className="flex h-10 items-center rounded-md border border-input bg-muted/40 px-3 text-sm text-gray-700">
                    {businessName || 'Your MCOM Central business'}
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label
                    htmlFor="individualUseOnly"
                    className="flex items-center"
                  >
                    Individual use only{' '}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <HelpCircle className="h-4 w-4 ml-1 text-gray-400" />
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>
                          If enabled, this coupon cannot be used in conjunction
                          with other coupons.
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </Label>
                  <div className="flex items-center space-x-2 pt-2">
                    <Switch
                      id="individualUseOnly"
                      checked={formData.individualUseOnly}
                      onCheckedChange={handleSwitchChange}
                    />
                    <span className="text-base text-gray-600">
                      This coupon cannot be used with other coupons.
                    </span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="grid gap-2">
                  <Label htmlFor="minSpend">Minimum order spend (£)</Label>
                  <p className="text-sm text-gray-500">
                    Optional. Coupon only applies when the cart reaches this amount.
                  </p>
                  <Input
                    id="minSpend"
                    name="minSpend"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="No minimum"
                    value={formData.minSpend}
                    onChange={handleInputChange}
                  />
                  {errors.minSpend && (
                    <p className="text-sm text-red-600">{errors.minSpend}</p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="maxSpend">Maximum order spend (£)</Label>
                  <p className="text-sm text-gray-500">
                    Optional. Coupon only applies up to this cart amount.
                  </p>
                  <Input
                    id="maxSpend"
                    name="maxSpend"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="No maximum"
                    value={formData.maxSpend}
                    onChange={handleInputChange}
                  />
                  {errors.maxSpend && (
                    <p className="text-sm text-red-600">{errors.maxSpend}</p>
                  )}
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="allowedEmails">Allowed emails (optional)</Label>
                <p className="text-sm text-gray-500">
                  Restrict this coupon to specific customer emails. Separate multiple emails with commas or new lines.
                </p>
                <Textarea
                  id="allowedEmails"
                  name="allowedEmails"
                  rows={3}
                  placeholder="customer@example.com, vip@example.com"
                  value={formData.allowedEmails}
                  onChange={handleInputChange}
                />
                {errors.allowedEmails && (
                  <p className="text-sm text-red-600">{errors.allowedEmails}</p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Usage Limits */}
          <Card>
            <CardHeader>
              <h2 className="text-xl font-semibold text-gray-700 flex items-center">
                <Tag className="h-6 w-6 mr-3 text-gray-500" />
                Usage limits
              </h2>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="grid gap-2">
                <Label htmlFor="usageLimit">
                  Usage limit per coupon
                </Label>
                <Input
                  id="usageLimit"
                  name="usageLimit"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Unlimited usage"
                  value={formData.usageLimit}
                  onChange={handleInputChange}
                />
                {errors.usageLimit && (
                  <p className="text-sm text-red-600">{errors.usageLimit}</p>
                )}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="perUserLimit">Usage limit per user</Label>
                <Input
                  id="perUserLimit"
                  name="perUserLimit"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="1"
                  value={formData.perUserLimit}
                  onChange={handleInputChange}
                />
                {errors.perUserLimit && (
                  <p className="text-sm text-red-600">{errors.perUserLimit}</p>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-orange-600 text-white hover:bg-orange-700 px-8 py-3 w-full sm:w-auto text-lg disabled:opacity-60"
            >
              {isSubmitting ? 'Saving…' : 'Save Changes'}{' '}
              {!isSubmitting && <ArrowRight className="h-5 w-5 ml-2" />}
            </Button>
          </div>
        </form>
      </div>
      <Dialog open={isSuccess} onOpenChange={setIsSuccess}>
        <DialogContent>
          <DialogHeader>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{
                type: 'spring',
                stiffness: 260,
                damping: 20,
              }}
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100"
            >
              <CheckCircle className="h-6 w-6 text-green-600" />
            </motion.div>
            <DialogTitle className="text-center">
              Coupon Updated!
            </DialogTitle>
            <DialogDescription className="text-center">
              The coupon has been updated successfully.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-center">
            <Button onClick={() => router.push('/dashboard/coupons')}>
              Go to Coupons
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default EditCouponPage;
