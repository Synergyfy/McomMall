"use client";

import { useState } from "react";
import { Gift, User } from "lucide-react";
import {
  InitiateVoucherPurchaseDto,
  Voucher,
  VoucherProduct,
} from "@/service/vouchers/types";
import Accordion from "@/components/gift-card/Accordion";
import { CURRENCY, cn } from "@/lib/utils";
import VoucherPreviewCard, {
  formatVoucherAmount,
  getVoucherExpiryLabel,
  getVoucherUsageLabel,
} from "./VoucherPreviewCard";
import VoucherPaymentModal from "./VoucherPaymentModal";

interface NewVoucherFlowProps {
  product: VoucherProduct;
  onPurchaseSuccess: (voucher: Voucher) => void;
}

interface Errors {
  amount?: string;
  customAmount?: string;
  recipientName?: string;
  recipientEmail?: string;
  deliveryDate?: string;
}

const formatDateInput = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const NewVoucherFlow = ({ product, onPurchaseSuccess }: NewVoucherFlowProps) => {
  const [selectedAmount, setSelectedAmount] = useState<number | null>(
    product.fixedAmounts?.length ? product.fixedAmounts[0] : null
  );
  const [customAmountInput, setCustomAmountInput] = useState("");
  const [recipientType, setRecipientType] = useState<
    "myself" | "someoneElse"
  >("myself");
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [personalMessage, setPersonalMessage] = useState("");
  const [deliveryType, setDeliveryType] = useState<"now" | "scheduled">("now");
  const [deliveryDate, setDeliveryDate] = useState<Date | null>(null);
  const [deliveryTime, setDeliveryTime] = useState("09:00");
  const [errors, setErrors] = useState<Errors>({});
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [purchaseDetails, setPurchaseDetails] = useState<Omit<
    InitiateVoucherPurchaseDto,
    "paymentProvider"
  > | null>(null);

  const canGift = Boolean(product.allowGifting);
  const isGift = canGift && recipientType === "someoneElse";
  const hasAmountOptions =
    (product.fixedAmounts?.length ?? 0) > 0 || Boolean(product.allowCustomAmount);

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDeliveryDate = formatDateInput(tomorrow);

  const defaultBadgeAmount = product.fixedAmounts?.length
    ? Math.min(...product.fixedAmounts)
    : product.minCustomAmount ?? 0;
  const previewAmountLabel =
    selectedAmount != null
      ? formatVoucherAmount(selectedAmount)
      : product.fixedAmounts?.length
        ? `From ${formatVoucherAmount(Math.min(...product.fixedAmounts))}`
        : product.allowCustomAmount && product.minCustomAmount
          ? `From ${formatVoucherAmount(product.minCustomAmount)}`
          : "—";
  const badgeAmount = formatVoucherAmount(
    selectedAmount ?? defaultBadgeAmount
  );

  const handleRecipientTypeChange = (type: "myself" | "someoneElse") => {
    if (type === "someoneElse" && !canGift) return;
    setRecipientType(type);
    setErrors((prev) => ({
      ...prev,
      recipientName: undefined,
      recipientEmail: undefined,
      deliveryDate: undefined,
    }));
  };

  const handleFixedAmountClick = (amount: number) => {
    setSelectedAmount(amount);
    setCustomAmountInput("");
    setErrors((prev) => ({
      ...prev,
      amount: undefined,
      customAmount: undefined,
    }));
  };

  const handleCustomAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setCustomAmountInput(value);
    const numericValue = parseFloat(value);
    setSelectedAmount(Number.isFinite(numericValue) ? numericValue : null);
    setErrors((prev) => ({
      ...prev,
      amount: undefined,
      customAmount: undefined,
    }));
  };

  const validate = () => {
    const newErrors: Errors = {};
    if (!selectedAmount || selectedAmount <= 0) {
      newErrors.amount = "Please select or enter a voucher amount.";
    }
    if (product.allowCustomAmount && customAmountInput) {
      const value = parseFloat(customAmountInput);
      if (Number.isNaN(value)) {
        newErrors.customAmount = "Please enter a valid number.";
      } else if (
        (product.minCustomAmount != null && value < product.minCustomAmount) ||
        (product.maxCustomAmount != null && value > product.maxCustomAmount)
      ) {
        newErrors.customAmount = `Amount must be between ${CURRENCY}${
          product.minCustomAmount ?? 0
        } and ${CURRENCY}${product.maxCustomAmount ?? "any"}.`;
      }
    }
    if (isGift) {
      if (!recipientName.trim()) {
        newErrors.recipientName = "Recipient name is required.";
      }
      if (!recipientEmail.trim()) {
        newErrors.recipientEmail = "Recipient email is required.";
      } else if (!/^\S+@\S+\.\S+$/.test(recipientEmail.trim())) {
        newErrors.recipientEmail = "Email address is invalid.";
      }
      if (deliveryType === "scheduled") {
        if (!deliveryDate) {
          newErrors.deliveryDate = "Please choose a delivery date.";
        } else {
          const [hours, minutes] = deliveryTime.split(":").map(Number);
          const scheduledDate = new Date(deliveryDate);
          scheduledDate.setHours(hours || 0, minutes || 0, 0, 0);
          if (scheduledDate.getTime() <= Date.now()) {
            newErrors.deliveryDate =
              "Delivery date and time must be in the future.";
          }
        }
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = () => {
    if (!validate() || !selectedAmount) return;
    const details: Omit<InitiateVoucherPurchaseDto, "paymentProvider"> = {
      voucherProductId: product.id,
      amount: Number(selectedAmount),
      ...(isGift
        ? {
            recipientName: recipientName.trim(),
            recipientEmail: recipientEmail.trim(),
            ...(personalMessage.trim()
              ? { personalMessage: personalMessage.trim() }
              : {}),
            ...(deliveryType === "scheduled" && deliveryDate
              ? {
                  deliveryDate: (() => {
                    const [hours, minutes] = deliveryTime.split(":").map(Number);
                    const scheduledDate = new Date(deliveryDate);
                    scheduledDate.setHours(hours || 0, minutes || 0, 0, 0);
                    return scheduledDate.toISOString();
                  })(),
                }
              : {}),
          }
        : {}),
    };
    setPurchaseDetails(details);
    setIsPaymentModalOpen(true);
  };

  const handlePaymentSuccess = (voucher: Voucher) => {
    setIsPaymentModalOpen(false);
    setPurchaseDetails(null);
    onPurchaseSuccess(voucher);
  };

  const handlePaymentClose = () => {
    setIsPaymentModalOpen(false);
    setPurchaseDetails(null);
  };

  return (
    <>
      <div className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
            <h1 className="text-3xl font-bold mb-4">Create Your Voucher</h1>

            <div className="mb-6">
              <p className="mb-2 text-sm font-medium text-gray-700">
                Who is this voucher for?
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
                      !isGift
                        ? "bg-orange-600 text-white"
                        : "bg-gray-100 text-gray-600"
                    )}
                  >
                    <User className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">For You</span>
                    <span className="block text-xs opacity-80">
                      Added to your account
                    </span>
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
                      : "Gifting is not enabled for this voucher."
                  }
                  className={cn(
                    "flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-all",
                    isGift
                      ? "border-orange-600 bg-orange-50 text-orange-700 shadow-sm"
                      : "border-gray-200 bg-white text-gray-700 hover:border-orange-300",
                    !canGift &&
                      "cursor-not-allowed opacity-50 hover:border-gray-200"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      isGift
                        ? "bg-orange-600 text-white"
                        : "bg-gray-100 text-gray-600"
                    )}
                  >
                    <Gift className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">
                      Gift Someone
                    </span>
                    <span className="block text-xs opacity-80">
                      Send to a recipient
                    </span>
                  </span>
                </button>
              </div>
              {!canGift && (
                <p className="mt-2 text-xs text-gray-500">
                  Gifting is not enabled for this voucher, so it can only be
                  purchased for yourself.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Accordion title="1. Choose Value" isOpen={true}>
                {product.bonusAmount && product.bonusThreshold && (
                  <div className="mb-4">
                    <span className="rounded-full bg-green-100 px-3 py-1 text-sm text-green-800">
                      Buy for {CURRENCY}
                      {product.bonusThreshold} and get {CURRENCY}
                      {product.bonusAmount} extra!
                    </span>
                  </div>
                )}
                {!hasAmountOptions && (
                  <p className="mb-4 rounded-md bg-rose-50 p-3 text-sm text-rose-700">
                    This voucher does not have an online purchase amount yet.
                    Ask the business to add fixed amounts or a custom amount.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {product.fixedAmounts?.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => handleFixedAmountClick(value)}
                      className={`px-6 py-3 rounded-lg text-lg font-semibold transition-all duration-200 ${
                        selectedAmount === value && !customAmountInput
                          ? "bg-orange-600 text-white shadow-md scale-105"
                          : "bg-white text-gray-800 border border-gray-300 hover:bg-gray-100"
                      }`}
                    >
                      {CURRENCY}
                      {value}
                    </button>
                  ))}
                </div>
                {product.allowCustomAmount && (
                  <div className="mt-4">
                    <label
                      htmlFor="customAmount"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Or enter a custom amount
                    </label>
                    <input
                      type="number"
                      id="customAmount"
                      name="customAmount"
                      value={customAmountInput}
                      onChange={handleCustomAmountChange}
                      placeholder={`Enter amount between ${CURRENCY}${
                        product.minCustomAmount ?? 0
                      } and ${CURRENCY}${product.maxCustomAmount ?? "any"}`}
                      className={`mt-1 block w-full px-3 py-2 border ${
                        errors.customAmount
                          ? "border-red-500"
                          : "border-gray-300"
                      } rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500`}
                    />
                    {errors.customAmount && (
                      <p className="text-red-500 text-xs mt-1">
                        {errors.customAmount}
                      </p>
                    )}
                  </div>
                )}
                {errors.amount && (
                  <p className="text-red-500 text-xs mt-2">{errors.amount}</p>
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
                        value={recipientName}
                        onChange={(e) => {
                          setRecipientName(e.target.value);
                          if (errors.recipientName) {
                            setErrors((prev) => ({
                              ...prev,
                              recipientName: undefined,
                            }));
                          }
                        }}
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
                        value={recipientEmail}
                        onChange={(e) => {
                          setRecipientEmail(e.target.value);
                          if (errors.recipientEmail) {
                            setErrors((prev) => ({
                              ...prev,
                              recipientEmail: undefined,
                            }));
                          }
                        }}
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
                        htmlFor="personalMessage"
                        className="block text-sm font-medium text-gray-700"
                      >
                        Personal Message (Optional)
                      </label>
                      <textarea
                        id="personalMessage"
                        name="personalMessage"
                        rows={4}
                        value={personalMessage}
                        onChange={(e) => setPersonalMessage(e.target.value)}
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-orange-500 focus:border-orange-500"
                      />
                    </div>
                    {product.allowSharing && (
                      <p className="text-xs text-gray-500">
                        Sharing is enabled for this voucher. After purchase you
                        can invite friends from My Vouchers; they must accept
                        before they can spend.
                      </p>
                    )}
                  </div>
                </Accordion>
              )}

              {isGift && (
                <Accordion title="3. Delivery Options" isOpen={true}>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        When should the voucher be delivered?
                      </label>
                      <div className="mt-2 flex space-x-4">
                        <label className="flex items-center">
                          <input
                            type="radio"
                            name="delivery.type"
                            value="now"
                            checked={deliveryType === "now"}
                            onChange={() => {
                              setDeliveryType("now");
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
                            checked={deliveryType === "scheduled"}
                            onChange={() => setDeliveryType("scheduled")}
                            className="form-radio h-4 w-4 text-orange-600 border-gray-300 focus:ring-orange-500"
                          />
                          <span className="ml-2 text-sm text-gray-700">
                            Schedule for Later
                          </span>
                        </label>
                      </div>
                    </div>
                    {deliveryType === "scheduled" && (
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
                            value={deliveryDate ? formatDateInput(deliveryDate) : ""}
                            min={minDeliveryDate}
                            onChange={(e) => {
                              const value = e.target.value;
                              setDeliveryDate(
                                value ? new Date(`${value}T12:00:00`) : null
                              );
                              if (errors.deliveryDate) {
                                setErrors((prev) => ({
                                  ...prev,
                                  deliveryDate: undefined,
                                }));
                              }
                            }}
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
                            value={deliveryTime}
                            onChange={(e) => {
                              setDeliveryTime(e.target.value);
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
                title={isGift ? "4. Review & Pay" : "2. Review & Pay"}
              >
                <div className="space-y-4 text-sm">
                  <div className="flex justify-between">
                    <span className="font-medium text-gray-600">Amount:</span>
                    <span className="font-semibold">
                      {selectedAmount != null
                        ? formatVoucherAmount(selectedAmount)
                        : "—"}
                    </span>
                  </div>
                  {product.bonusAmount &&
                    product.bonusThreshold &&
                    selectedAmount != null &&
                    selectedAmount >= product.bonusThreshold && (
                      <div className="flex justify-between text-green-600">
                        <span className="font-medium">Bonus:</span>
                        <span className="font-semibold">
                          {formatVoucherAmount(product.bonusAmount)}
                        </span>
                      </div>
                    )}
                  {isGift ? (
                    <>
                      <div className="flex justify-between gap-4">
                        <span className="font-medium text-gray-600">
                          Recipient Name:
                        </span>
                        <span className="font-semibold text-right">
                          {recipientName.trim() || "N/A"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="font-medium text-gray-600">
                          Recipient Email:
                        </span>
                        <span className="font-semibold text-right break-all">
                          {recipientEmail.trim() || "N/A"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="font-medium text-gray-600">
                          Delivery:
                        </span>
                        <span className="font-semibold text-right">
                          {deliveryType === "now"
                            ? "Send Immediately"
                            : `Scheduled for ${
                                deliveryDate?.toLocaleDateString() || "N/A"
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
                  <div className="flex justify-between">
                    <span className="font-medium text-gray-600">
                      Validity:
                    </span>
                    <span className="font-semibold">
                      {getVoucherExpiryLabel(product)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-medium text-gray-600">Usage:</span>
                    <span className="font-semibold">
                      {getVoucherUsageLabel(product.usage)}
                    </span>
                  </div>
                  <div className="pt-4">
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={!hasAmountOptions}
                      className="w-full bg-orange-600 text-white font-bold py-3 px-4 rounded-md hover:bg-orange-700 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Save and Continue
                    </button>
                  </div>
                </div>
              </Accordion>
            </div>
          </div>

          <div className="sticky top-8 self-start">
            <div className="w-full flex flex-col items-center space-y-6">
              <VoucherPreviewCard
                product={product}
                amountLabel={previewAmountLabel}
                badgeAmount={badgeAmount}
                isGift={isGift}
                recipientName={recipientName}
                className="max-w-md"
              />
              <div className="w-full max-w-md space-y-4">
                {isGift ? (
                  <>
                    <div className="bg-gray-50 border rounded-lg p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                        To
                      </p>
                      <p className="font-semibold text-base text-gray-800">
                        {recipientName.trim() || "Recipient Name"}
                      </p>
                      <p className="text-sm text-gray-600">
                        {recipientEmail.trim() || "recipient@example.com"}
                      </p>
                    </div>
                    <div className="bg-gray-50 border rounded-lg p-4 min-h-[100px]">
                      <p className="italic text-gray-700">
                        {personalMessage.trim() ||
                          "Your personal message will appear here..."}
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="rounded-lg border border-orange-100 bg-orange-50/60 p-4 text-sm text-gray-700">
                    <p className="font-semibold text-gray-800">For You</p>
                    <p className="mt-0.5">
                      This voucher will be added to your account after
                      purchase.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {purchaseDetails && (
        <VoucherPaymentModal
          isOpen={isPaymentModalOpen}
          onClose={handlePaymentClose}
          purchaseDetails={purchaseDetails}
          onSuccess={handlePaymentSuccess}
        />
      )}
    </>
  );
};

export default NewVoucherFlow;
