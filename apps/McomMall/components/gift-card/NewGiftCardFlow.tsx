"use client";

import { useState, ChangeEvent, useMemo, useEffect } from "react";
import ReactDOMServer from "react-dom/server";
import { toast } from "sonner";
import { GiftCardTemplate } from "@/service/gift-card/types";
import NewGiftCardPreview from "./NewGiftCardPreview";
import Accordion from "./Accordion";
import { Gift, Loader2, UploadCloud, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveCardImage } from "@/lib/card-image";
import { compressImageToMaxBytes } from "@/lib/image-crop";
import GiftCardEmail from "./GiftCardEmail";
import { useGetGiftCardAssets } from "@/service/hooks/useGiftCardService";
import { AssetCategory, InitiatePurchaseDto } from "@/service/gift-cards/types";
import { useGetUserProfile } from "@/service/user/hook";
import PaymentModal from "./PaymentModal";
import SuccessAnimation from "./SuccessAnimation";
import { useImageCrop } from "@/components/media/ImageCropProvider";

interface Errors {
  recipientName?: string;
  recipientEmail?: string;
  customAmount?: string;
  deliveryDate?: string;
}

const formatDateInput = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

interface NewGiftCardFlowProps {
  template: GiftCardTemplate;
}

const NewGiftCardFlow = ({ template }: NewGiftCardFlowProps) => {
  const { cropImage } = useImageCrop();
  const { data: profile } = useGetUserProfile();
  const { assets, isLoading } = useGetGiftCardAssets(template.id);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isPaymentModalOpen, setPaymentModalOpen] = useState(false);
  const [showSuccessAnimation, setShowSuccessAnimation] = useState(false);
  const [purchaseDetails, setPurchaseDetails] = useState<Omit<InitiatePurchaseDto, "paymentProvider"> | null>(null);
  const [customAmountInput, setCustomAmountInput] = useState('');
  const [isUploadingCustomImage, setIsUploadingCustomImage] = useState(false);

  const [formData, setFormData] = useState({
    recipientType: "myself" as "myself" | "someoneElse",
    amount: template.fixedAmounts?.[0] ?? template.minCustomAmount ?? 25,
    recipientName: "",
    senderName: "",
    recipientEmail: "",
    personalMessage: "",
    design: {
      assetUrl: null as string | null,
      customImage: null as string | null,
      backgroundImageUrl:
        resolveCardImage(template as unknown as Parameters<typeof resolveCardImage>[0]) ?? null,
      logoUrl: template.logoUrl ?? null,
      title: template.name,
      titleColor: template.textColor ?? "#000000",
      cardColor: template.backgroundColor ?? "#f0f0f0",
      additionalContent: template.description ?? "",
      redeemButtonText: "Redeem Gift",
      redeemButtonColor: "#ea580c",
      redeemButtonTextColor: "#ffffff",
    },
    delivery: {
      type: "now" as "now" | "scheduled",
      date: null as Date | null,
      time: "09:00",
    },
  });
  const [errors, setErrors] = useState<Errors>({});
  const canGift = Boolean(template.allowGifting);
  const isGift = canGift && formData.recipientType === "someoneElse";
  const selfName =
    `${profile?.firstName ?? ""} ${profile?.lastName ?? ""}`.trim() ||
    profile?.name ||
    "";
  const selfEmail = profile?.email || "";
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDeliveryDate = formatDateInput(tomorrow);
  const effectiveSenderName = isGift
    ? formData.senderName.trim() || selfName
    : selfName || formData.senderName.trim();

  useEffect(() => {
    if (!selfName) return;
    setFormData((prev) =>
      prev.senderName ? prev : { ...prev, senderName: selfName }
    );
  }, [selfName]);

  const effectiveRecipientName = isGift
    ? formData.recipientName
    : selfName || formData.recipientName;
  const effectiveRecipientEmail = isGift
    ? formData.recipientEmail
    : selfEmail || formData.recipientEmail;

  const categories = useMemo(() => {
    if (!assets) return [];
    const allCategories = assets.flatMap((asset) => asset.categories);
    const uniqueCategories = allCategories.reduce((acc, category) => {
      if (!acc.find((c) => c.id === category.id)) {
        acc.push(category);
      }
      return acc;
    }, [] as AssetCategory[]);
    return uniqueCategories;
  }, [assets]);

  const filteredAssets = useMemo(() => {
    if (!assets) return [];
    if (!selectedCategory) return assets;
    return assets.filter((asset) =>
      asset.categories.some((c) => c.id === selectedCategory)
    );
  }, [assets, selectedCategory]);

  useEffect(() => {
    if (categories.length > 0 && !selectedCategory) {
      setSelectedCategory(categories[0].id);
    }
  }, [categories, selectedCategory]);

  const validate = () => {
    const newErrors: Errors = {};
    if (isGift) {
      if (!formData.recipientName) {
        newErrors.recipientName = "Recipient name is required.";
      }
      if (!formData.recipientEmail) {
        newErrors.recipientEmail = "Recipient email is required.";
      } else if (!/\S+@\S+\.\S+/.test(formData.recipientEmail)) {
        newErrors.recipientEmail = "Email address is invalid.";
      }
      if (formData.delivery.type === "scheduled") {
        if (!formData.delivery.date) {
          newErrors.deliveryDate = "Please choose a delivery date.";
        } else {
          const [hours, minutes] = formData.delivery.time
            .split(":")
            .map(Number);
          const scheduledDate = new Date(formData.delivery.date);
          scheduledDate.setHours(hours || 0, minutes || 0, 0, 0);
          if (scheduledDate.getTime() <= Date.now()) {
            newErrors.deliveryDate =
              "Delivery date and time must be in the future.";
          }
        }
      }
    } else if (!selfEmail) {
      newErrors.recipientEmail =
        "We could not resolve your account email. Please refresh and try again.";
    }

    if (template.allowCustomAmount && customAmountInput) {
      const value = parseFloat(customAmountInput);
      if (isNaN(value)) {
        newErrors.customAmount = 'Please enter a valid number.';
      } else if (
        template.minCustomAmount !== undefined &&
        template.maxCustomAmount !== undefined &&
        (value < template.minCustomAmount || value > template.maxCustomAmount)
      ) {
        newErrors.customAmount = `Amount must be between £${template.minCustomAmount} and £${template.maxCustomAmount}.`;
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleRecipientTypeChange = (type: "myself" | "someoneElse") => {
    if (type === "someoneElse" && !canGift) return;
    setFormData((prev) => ({ ...prev, recipientType: type }));
    setErrors((prev) => ({
      ...prev,
      recipientName: undefined,
      recipientEmail: undefined,
      deliveryDate: undefined,
    }));
  };

  const handleDeliveryDateChange = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      delivery: {
        ...prev.delivery,
        date: value ? new Date(`${value}T12:00:00`) : null,
      },
    }));
    if (errors.deliveryDate) {
      setErrors((prev) => ({ ...prev, deliveryDate: undefined }));
    }
  };

  const handleInputChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    const [section, field] = name.split(".");

    if (section === "design" && field) {
      setFormData((prev) => ({
        ...prev,
        design: { ...prev.design, [field]: value },
      }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }

    if (errors[name as keyof Errors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleAmountChange = (amount: number) => {
    setFormData((prev) => ({ ...prev, amount }));
    setCustomAmountInput('');
    if (errors.customAmount) {
      setErrors((prev) => ({ ...prev, customAmount: undefined }));
    }
  };

  const handleCustomAmountChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setCustomAmountInput(value);
    const numericValue = parseFloat(value);

    if (!isNaN(numericValue) && numericValue > 0) {
      setFormData((prev) => ({ ...prev, amount: numericValue }));
    }
  };

  const handleCategoryChange = (categoryId: string) => {
    setSelectedCategory(categoryId);
  };

  const handleAssetSelect = (assetUrl: string) => {
    setFormData((prev) => ({
      ...prev,
      design: { ...prev.design, assetUrl: assetUrl, customImage: null },
    }));
  };

  const handleCustomImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Please choose an image up to 10MB.');
      return;
    }

    try {
      const prepared = await cropImage(file, {
        showAspectOptions: true,
        title: 'Crop gift card image',
        description: 'Choose a ratio or keep the full image, then tap “Crop & use”.',
        maxDimension: 1600,
        quality: 0.85,
      });
      if (!prepared) return;

      setIsUploadingCustomImage(true);

      // Keep the upload comfortably under nginx's default 1 MB request limit
      // even when the customer starts with a 3–5 MB photo.
      const compressed = await compressImageToMaxBytes(prepared, {
        maxBytes: 900 * 1024,
        maxDimension: 1600,
        quality: 0.85,
      });

      const uploadFormData = new FormData();
      uploadFormData.append('file', compressed);
      const response = await fetch('/api/upload/gift-card', {
        method: 'POST',
        body: uploadFormData,
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || 'Could not upload your gift card image.');
      }
      const uploaded = await response.json();
      const imageUrl = uploaded.secure_url || uploaded.url;
      if (!imageUrl) {
        throw new Error('The image upload did not return a URL.');
      }

      setFormData((prev) => ({
        ...prev,
        design: {
          ...prev.design,
          customImage: imageUrl,
          assetUrl: null,
        },
      }));
    } catch (error: any) {
      toast.error(error?.message || 'Could not upload your gift card image.');
    } finally {
      setIsUploadingCustomImage(false);
    }
  };

  const handleSave = () => {
    const isValid = validate();
    if (isValid) {
      const emailFormData = {
        ...formData,
        recipientName: effectiveRecipientName,
        recipientEmail: effectiveRecipientEmail,
        senderName: effectiveSenderName,
        businessName: template.businessName,
        isGift,
        expiryPeriodDays: template.expiryPeriodDays,
      };
      const emailHtml = ReactDOMServer.renderToStaticMarkup(
        <GiftCardEmail formData={emailFormData} embedCodeToken />
      );

      const selectedAsset = assets?.find(asset => asset.url === formData.design.assetUrl);

      const details: Omit<InitiatePurchaseDto, "paymentProvider"> = {
        templateId: template.id,
        amount: formData.amount,
        recipientEmail: effectiveRecipientEmail,
        recipientName: effectiveRecipientName,
        ...(isGift
          ? {
              senderName: effectiveSenderName,
              senderEmail: selfEmail || undefined,
              personalMessage: formData.personalMessage,
              ...(formData.delivery.type === "scheduled" &&
              formData.delivery.date
                ? {
                    deliveryDate: (() => {
                      const [hours, minutes] = formData.delivery.time
                        .split(":")
                        .map(Number);
                      const scheduledDate = new Date(formData.delivery.date);
                      scheduledDate.setHours(hours || 0, minutes || 0, 0, 0);
                      return scheduledDate.toISOString();
                    })(),
                  }
                : {}),
            }
          : {}),
        assetId: selectedAsset?.id,
        htmlBody: emailHtml,
      };

      setPurchaseDetails(details);
      setPaymentModalOpen(true);
    }
  };

  const handlePaymentSuccess = () => {
    setPaymentModalOpen(false);
    setShowSuccessAnimation(true);
  };

  const handlePaymentModalClose = () => {
    setPaymentModalOpen(false);
    setPurchaseDetails(null);
  };

  const handleSuccessDone = () => {
    setShowSuccessAnimation(false);
  };

  return (
    <>
      <div className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
            <h1 className="text-3xl font-bold mb-4">Create Your Gift Card</h1>

            <div className="mb-6">
              <p className="mb-2 text-sm font-medium text-gray-700">
                Who is this gift card for?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleRecipientTypeChange("myself")}
                  aria-pressed={!isGift}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-all",
                    !isGift
                      ? "border-orange-600 bg-orange-50 text-orange-700 shadow-sm"
                      : "border-gray-200 bg-white text-gray-700 hover:border-orange-300"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      !isGift ? "bg-orange-600 text-white" : "bg-gray-100 text-gray-600"
                    )}
                  >
                    <User className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">For You</span>
                    <span className="block text-xs opacity-80">Added to your account</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRecipientTypeChange("someoneElse")}
                  disabled={!canGift}
                  aria-pressed={isGift}
                  title={
                    canGift
                      ? undefined
                      : "Gifting is not enabled for this gift card template."
                  }
                  className={cn(
                    "flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-all",
                    isGift
                      ? "border-orange-600 bg-orange-50 text-orange-700 shadow-sm"
                      : "border-gray-200 bg-white text-gray-700 hover:border-orange-300",
                    !canGift && "cursor-not-allowed opacity-50 hover:border-gray-200"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      isGift ? "bg-orange-600 text-white" : "bg-gray-100 text-gray-600"
                    )}
                  >
                    <Gift className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">Gift Someone</span>
                    <span className="block text-xs opacity-80">Send to a recipient</span>
                  </span>
                </button>
              </div>
              {!canGift && (
                <p className="mt-2 text-xs text-gray-500">
                  Gifting is not enabled for this card, so it can only be purchased for yourself.
                </p>
              )}
              {!isGift && errors.recipientEmail && (
                <p className="mt-2 text-xs text-red-500">{errors.recipientEmail}</p>
              )}
            </div>

            <div className="space-y-2">
              <Accordion title="1. Choose Value" isOpen={true}>
    {template.bonusAmount && template.bonusThreshold && (
        <div className="mb-4">
            <span className="rounded-full bg-green-100 px-3 py-1 text-sm text-green-800">
                Buy for £{template.bonusThreshold} and get £{template.bonusAmount} extra!
            </span>
        </div>
    )}
                <div className="flex flex-wrap gap-2">
                  {template.fixedAmounts?.map((value) => (
                      <button
                        key={value}
                        onClick={() => handleAmountChange(value)}
                        className={`px-6 py-3 rounded-lg text-lg font-semibold transition-all duration-200 ${
                          formData.amount === value && !customAmountInput
                            ? "bg-orange-600 text-white shadow-md scale-105"
                            : "bg-white text-gray-800 border border-gray-300 hover:bg-gray-100"
                        }`}
                      >
                        £{value}
                      </button>
                    ))}
                </div>
                {template.allowCustomAmount && (
                  <div className="mt-4">
                    <label htmlFor="customAmount" className="block text-sm font-medium text-gray-700">
                      Or enter a custom amount
                    </label>
                    <input
                      type="number"
                      id="customAmount"
                      name="customAmount"
                      value={customAmountInput}
                      onChange={handleCustomAmountChange}
                      placeholder={
                        `Enter amount between £${template.minCustomAmount} and £${template.maxCustomAmount}`
                      }
                      className={`mt-1 block w-full px-3 py-2 border ${
                        errors.customAmount
                          ? "border-red-500"
                          : "border-gray-300"
                      } rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500`}
                    />
                    {errors.customAmount && (
                      <p className="text-red-500 text-xs mt-1">{errors.customAmount}</p>
                    )}
                  </div>
                )}
              </Accordion>
            {isGift && (
              <Accordion title="2. Recipient Details" isOpen={true}>
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="recipientName"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Recipient Name
                    </label>
                    <input
                      type="text"
                      id="recipientName"
                      name="recipientName"
                      value={formData.recipientName}
                      onChange={handleInputChange}
                      className={`mt-1 block w-full px-3 py-2 border ${
                        errors.recipientName
                          ? "border-red-500"
                          : "border-gray-300"
                      } rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500`}
                    />
                    {errors.recipientName && (
                      <p className="text-red-500 text-xs mt-1">
                        {errors.recipientName}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="recipientEmail"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Recipient Email
                    </label>
                    <input
                      type="email"
                      id="recipientEmail"
                      name="recipientEmail"
                      value={formData.recipientEmail}
                      onChange={handleInputChange}
                      className={`mt-1 block w-full px-3 py-2 border ${
                        errors.recipientEmail
                          ? "border-red-500"
                          : "border-gray-300"
                      } rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500`}
                    />
                    {errors.recipientEmail && (
                      <p className="text-red-500 text-xs mt-1">
                        {errors.recipientEmail}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="senderName"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Sender Name (Optional)
                    </label>
                    <input
                      type="text"
                      id="senderName"
                      name="senderName"
                      value={formData.senderName || ""}
                      onChange={handleInputChange}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="personalMessage"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Personal Message (Optional)
                    </label>
                    <textarea
                      id="personalMessage"
                      name="personalMessage"
                      rows={4}
                      value={formData.personalMessage}
                      onChange={handleInputChange}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500"
                    />
                  </div>
                  {template.allowSharing && (
                    <p className="text-xs text-gray-500">
                      Sharing is enabled for this card. After purchase you can
                      invite friends from your gift card history; they must
                      accept before they can spend.
                    </p>
                  )}
                </div>
              </Accordion>
            )}
            <Accordion
              title={
                isGift
                  ? "3. Personalize your Card"
                  : "2. Personalize your Card"
              }
            >
              <div className="space-y-6">
                {/* Card Design */}
                <div className="space-y-4">
                  <label className="block text-sm font-medium text-gray-700">
                    Card Design
                  </label>
                  <div>
                    <label
                      htmlFor="design.title"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Title
                    </label>
                    <input
                      type="text"
                      id="design.title"
                      name="design.title"
                      value={formData.design.title}
                      onChange={handleInputChange}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="design.titleColor"
                        className="block text-sm font-medium text-gray-700"
                      >
                        Title Color
                      </label>
                      <input
                        type="color"
                        id="design.titleColor"
                        name="design.titleColor"
                        value={formData.design.titleColor}
                        onChange={handleInputChange}
                        className="h-12 p-1 w-full"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="design.cardColor"
                        className="block text-sm font-medium text-gray-700"
                      >
                        Card Color
                      </label>
                      <input
                        type="color"
                        id="design.cardColor"
                        name="design.cardColor"
                        value={formData.design.cardColor}
                        onChange={handleInputChange}
                        className="h-12 p-1 w-full"
                      />
                    </div>
                  </div>
                </div>

                {/* Redeem Button */}
                <div className="space-y-4">
                  <label className="block text-sm font-medium text-gray-700">
                    Redeem Button
                  </label>
                  <div>
                    <label
                      htmlFor="design.redeemButtonText"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Button Text
                    </label>
                    <input
                      type="text"
                      id="design.redeemButtonText"
                      name="design.redeemButtonText"
                      value={formData.design.redeemButtonText}
                      onChange={handleInputChange}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="design.redeemButtonColor"
                        className="block text-sm font-medium text-gray-700"
                      >
                        Button Color
                      </label>
                      <input
                        type="color"
                        id="design.redeemButtonColor"
                        name="design.redeemButtonColor"
                        value={formData.design.redeemButtonColor}
                        onChange={handleInputChange}
                        className="h-12 p-1 w-full"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="design.redeemButtonTextColor"
                        className="block text-sm font-medium text-gray-700"
                      >
                        Button Text Color
                      </label>
                      <input
                        type="color"
                        id="design.redeemButtonTextColor"
                        name="design.redeemButtonTextColor"
                        value={formData.design.redeemButtonTextColor}
                        onChange={handleInputChange}
                        className="h-12 p-1 w-full"
                      />
                    </div>
                  </div>
                </div>

                {/* Theme & Image */}
                <div className="space-y-4">
                  <label className="block text-sm font-medium text-gray-700">
                    Theme & Image
                  </label>
                  {isLoading ? (
                    <p>Loading themes...</p>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor="category"
                          className="block text-sm font-medium text-gray-700"
                        >
                          Select a category
                        </label>
                        <select
                          name="category"
                          id="category"
                          value={selectedCategory ?? ""}
                          onChange={(e) => handleCategoryChange(e.target.value)}
                          className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-orange-500 focus:border-orange-500 sm:text-sm rounded-md"
                        >
                          {categories.map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700">
                          Choose a design
                        </label>
                        <div className="grid grid-cols-3 gap-4 mt-2">
                          {filteredAssets.map((asset) => (
                            <div
                              key={asset.id}
                              onClick={() => handleAssetSelect(asset.url)}
                              className={cn(
                                "cursor-pointer rounded-lg border-2 p-2 transition-all",
                                "hover:border-orange-500",
                                formData.design.assetUrl === asset.url
                                  ? "border-orange-600"
                                  : "border-gray-200"
                              )}
                            >
                              <img
                                src={asset.url}
                                alt={asset.name}
                                width={150}
                                height={100}
                                className="w-full h-auto rounded-md"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                  <div>
                    <label
                      htmlFor="customImageUpload"
                      className="w-full text-sm font-medium text-gray-700"
                    >
                      Or upload your own
                    </label>
                    <div className="mt-2 flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer bg-gray-50 hover:bg-gray-100">
                      <label
                        htmlFor="customImageUpload"
                        className={cn(
                          "flex flex-col items-center justify-center w-full h-full cursor-pointer",
                          isUploadingCustomImage && "cursor-wait opacity-70"
                        )}
                      >
                        {isUploadingCustomImage ? (
                          <>
                            <Loader2 className="w-8 h-8 mb-2 text-orange-600 animate-spin" />
                            <p className="text-sm text-gray-600">
                              Uploading your image…
                            </p>
                          </>
                        ) : (
                          <>
                            <UploadCloud className="w-8 h-8 mb-2 text-gray-500" />
                            <p className="mb-2 text-sm text-gray-500">
                              <span className="font-semibold">Click to upload</span>{" "}
                              or drag and drop
                            </p>
                            <p className="text-xs text-gray-500">
                              SVG, PNG, JPG or GIF · up to 10MB
                            </p>
                          </>
                        )}
                        <input
                          id="customImageUpload"
                          type="file"
                          className="hidden"
                          onChange={handleCustomImageUpload}
                          accept="image/*"
                          disabled={isUploadingCustomImage}
                        />
                      </label>
                    </div>
                    {formData.design.customImage && !isUploadingCustomImage && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            design: { ...prev.design, customImage: null },
                          }))
                        }
                        className="mt-2 text-xs font-medium text-red-600 hover:text-red-700"
                      >
                        Remove custom image
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </Accordion>
            {isGift && (
              <Accordion title="4. Delivery Options" isOpen={true}>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      When should we send the gift card?
                    </label>
                    <div className="mt-2 flex space-x-4">
                      <label className="flex items-center">
                        <input
                          type="radio"
                          name="delivery.type"
                          value="now"
                          checked={formData.delivery.type === "now"}
                          onChange={() => {
                            setFormData((prev) => ({
                              ...prev,
                              delivery: { ...prev.delivery, type: "now" },
                            }));
                            setErrors((prev) => ({
                              ...prev,
                              deliveryDate: undefined,
                            }));
                          }}
                          className="form-radio h-4 w-4 text-orange-600 border-gray-300 focus:ring-orange-500"
                        />
                        <span className="ml-2 text-sm text-gray-700">
                          Send Now
                        </span>
                      </label>
                      <label className="flex items-center">
                        <input
                          type="radio"
                          name="delivery.type"
                          value="scheduled"
                          checked={formData.delivery.type === "scheduled"}
                          onChange={() =>
                            setFormData((prev) => ({
                              ...prev,
                              delivery: { ...prev.delivery, type: "scheduled" },
                            }))
                          }
                          className="form-radio h-4 w-4 text-orange-600 border-gray-300 focus:ring-orange-500"
                        />
                        <span className="ml-2 text-sm text-gray-700">
                          Schedule for Later
                        </span>
                      </label>
                    </div>
                  </div>
                  {formData.delivery.type === "scheduled" && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="deliveryDate"
                          className="block text-sm font-medium text-gray-700"
                        >
                          Delivery Date
                        </label>
                        <input
                          type="date"
                          id="deliveryDate"
                          name="deliveryDate"
                          value={
                            formData.delivery.date
                              ? formatDateInput(formData.delivery.date)
                              : ""
                          }
                          min={minDeliveryDate}
                          onChange={(e) => handleDeliveryDateChange(e.target.value)}
                          className={`mt-1 block w-full px-3 py-2 border ${
                            errors.deliveryDate
                              ? "border-red-500"
                              : "border-gray-300"
                          } rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="deliveryTime"
                          className="block text-sm font-medium text-gray-700"
                        >
                          Delivery Time
                        </label>
                        <input
                          type="time"
                          id="deliveryTime"
                          name="deliveryTime"
                          value={formData.delivery.time}
                          onChange={(e) => {
                            setFormData((prev) => ({
                              ...prev,
                              delivery: { ...prev.delivery, time: e.target.value },
                            }));
                            if (errors.deliveryDate) {
                              setErrors((prev) => ({
                                ...prev,
                                deliveryDate: undefined,
                              }));
                            }
                          }}
                          className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500"
                        />
                      </div>
                      {errors.deliveryDate && (
                        <p className="text-red-500 text-xs sm:col-span-2">
                          {errors.deliveryDate}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </Accordion>
            )}
            <Accordion
              title={isGift ? "5. Review & Pay" : "3. Review & Pay"}
            >
              <div className="space-y-4 text-sm">
                <div className="flex justify-between">
                  <span className="font-medium text-gray-600">Amount:</span>
                  <span className="font-semibold">£{formData.amount}</span>
                </div>
                {template.bonusAmount && template.bonusThreshold && formData.amount >= template.bonusThreshold && (
                    <div className="flex justify-between text-green-600">
                        <span className="font-medium">Bonus:</span>
                        <span className="font-semibold">£{template.bonusAmount}</span>
                    </div>
                )}
                {isGift ? (
                  <>
                    <div className="flex justify-between">
                      <span className="font-medium text-gray-600">
                        Recipient Name:
                      </span>
                      <span className="font-semibold">
                        {effectiveRecipientName || "N/A"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-medium text-gray-600">
                        Recipient Email:
                      </span>
                      <span className="font-semibold break-all">
                        {effectiveRecipientEmail || "N/A"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-medium text-gray-600">Delivery:</span>
                      <span className="font-semibold">
                        {formData.delivery.type === "now"
                          ? "Send Immediately"
                          : `Scheduled for ${
                              formData.delivery.date?.toLocaleDateString() || "N/A"
                            }`}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between">
                    <span className="font-medium text-gray-600">
                      Purchasing for:
                    </span>
                    <span className="font-semibold">Myself</span>
                  </div>
                )}
                {template.expiryPeriodDays && (
                  <div className="flex justify-between">
                    <span className="font-medium text-gray-600">Valid for:</span>
                    <span className="font-semibold">
                      {template.expiryPeriodDays} days from purchase
                    </span>
                  </div>
                )}
                <div className="pt-4">
                  <button
                    onClick={handleSave}
                    disabled={isUploadingCustomImage}
                    className="w-full bg-orange-600 text-white font-bold py-3 px-4 rounded-md hover:bg-orange-700 transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isUploadingCustomImage
                      ? "Uploading image…"
                      : "Save and Continue"}
                  </button>
                </div>
              </div>
            </Accordion>
          </div>
        </div>
          <div className="sticky top-8 self-start">
            <NewGiftCardPreview
              formData={{
                ...formData,
                isGift,
                expiryPeriodDays: template.expiryPeriodDays,
                senderName: isGift
                  ? effectiveSenderName
                  : template.businessName || "MCOM Mall",
                businessName: template.businessName,
                recipientName: effectiveRecipientName || "",
                recipientEmail: effectiveRecipientEmail || "",
              }}
            />
          </div>
        </div>
      </div>
      {purchaseDetails && (
        <PaymentModal
          isOpen={isPaymentModalOpen}
          onClose={handlePaymentModalClose}
          purchaseDetails={purchaseDetails}
          onSuccess={handlePaymentSuccess}
        />
      )}
      {showSuccessAnimation && <SuccessAnimation onDone={handleSuccessDone} />}
    </>
  );
};

export default NewGiftCardFlow;