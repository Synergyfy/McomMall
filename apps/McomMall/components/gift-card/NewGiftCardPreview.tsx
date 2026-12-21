"use client";

import { motion } from "framer-motion";
import { CreditCard } from "lucide-react";
import { CURRENCY } from "@/lib/utils";

interface NewGiftCardPreviewProps {
  formData: {
    amount: number;
    recipientName: string;
    recipientEmail: string;
    personalMessage: string;
    isGift?: boolean;
    expiryPeriodDays?: number;
    design: {
      assetUrl: string | null;
      customImage: string | null;
      backgroundImageUrl?: string | null;
      logoUrl?: string | null;
      title: string;
      titleColor: string;
      cardColor: string;
      additionalContent?: string;
      redeemButtonText: string;
      redeemButtonColor: string;
      redeemButtonTextColor: string;
    };
  };
}

const NewGiftCardPreview = ({ formData }: NewGiftCardPreviewProps) => {
  const { design, isGift } = formData;
  const backgroundImage =
    design.customImage || design.assetUrl || design.backgroundImageUrl || null;
  const textShadowClass = backgroundImage
    ? "drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]"
    : "";
  const expiryLabel = formData.expiryPeriodDays
    ? (() => {
        const expiry = new Date();
        expiry.setDate(expiry.getDate() + Number(formData.expiryPeriodDays));
        return `${String(expiry.getMonth() + 1).padStart(2, "0")}/${String(
          expiry.getFullYear(),
        ).slice(-2)}`;
      })()
    : "12/28";

  return (
    <div className="w-full flex flex-col items-center space-y-6">
      <motion.div
        className="relative w-full max-w-md aspect-[1.586] rounded-2xl shadow-lg overflow-hidden border"
        style={{ backgroundColor: design.cardColor }}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0, backgroundColor: design.cardColor }}
        transition={{ duration: 0.5 }}
      >
        {backgroundImage && (
          <>
            <img
              src={backgroundImage}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/35" />
          </>
        )}

        <div className="relative z-10 flex h-full flex-col justify-between p-5 sm:p-6">
          <div className="flex justify-between items-start gap-3">
            <div className="min-w-0">
              <h2
                className={`text-xl sm:text-2xl font-semibold leading-tight line-clamp-2 break-words ${textShadowClass}`}
                style={{ color: design.titleColor }}
              >
                {design.title}
              </h2>
              {design.additionalContent && (
                <p
                  className={`mt-1 line-clamp-1 sm:line-clamp-2 text-[10px] sm:text-xs opacity-80 ${textShadowClass}`}
                  style={{ color: design.titleColor }}
                >
                  {design.additionalContent}
                </p>
              )}
            </div>
            {design.logoUrl ? (
              <div className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 bg-white/95 rounded-lg p-1.5 shadow-sm flex items-center justify-center">
                <img
                  src={design.logoUrl}
                  alt=""
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            ) : (
              <CreditCard
                size={24}
                className={`shrink-0 opacity-70 ${textShadowClass}`}
                style={{ color: design.titleColor }}
              />
            )}
          </div>

          <div className="text-left">
            <p
              className={`text-lg sm:text-2xl md:text-3xl font-mono tracking-wider opacity-85 ${textShadowClass}`}
              style={{ color: design.titleColor }}
            >
              4000 1234 5678 9010
            </p>
          </div>

          <div className="flex justify-between items-end gap-2">
            <div className="min-w-0">
              <p
                className={`text-[10px] sm:text-xs uppercase opacity-70 ${textShadowClass}`}
                style={{ color: design.titleColor }}
              >
                Card Holder
              </p>
              <p
                className={`text-sm sm:text-base font-medium truncate ${textShadowClass}`}
                style={{ color: design.titleColor }}
              >
                {formData.recipientName || "Recipient Name"}
              </p>
            </div>
            <div className="hidden sm:block">
              <p
                className={`text-[10px] sm:text-xs uppercase opacity-70 ${textShadowClass}`}
                style={{ color: design.titleColor }}
              >
                Expires
              </p>
              <p
                className={`text-sm sm:text-base font-medium ${textShadowClass}`}
                style={{ color: design.titleColor }}
              >
                {expiryLabel}
              </p>
            </div>
            <div
              className={`text-2xl sm:text-3xl font-bold shrink-0 ${textShadowClass}`}
              style={{ color: design.titleColor }}
            >
              {CURRENCY}
              {formData.amount}
            </div>
          </div>
        </div>
      </motion.div>

      <div className="w-full max-w-md space-y-4 pt-4">
        {isGift ? (
          <>
            <div className="bg-gray-50 border rounded-lg p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                To
              </p>
              <p className="font-semibold text-base text-gray-800">
                {formData.recipientName || "Recipient Name"}
              </p>
              <p className="text-sm text-gray-600">
                {formData.recipientEmail || "recipient@example.com"}
              </p>
            </div>
            <div className="bg-gray-50 border rounded-lg p-4 min-h-[100px]">
              <p className="italic text-gray-700">
                {formData.personalMessage ||
                  "Your personal message will appear here..."}
              </p>
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-orange-100 bg-orange-50/60 p-4 text-sm text-gray-700">
            <p className="font-semibold text-gray-800">For You</p>
            <p className="mt-0.5">
              This gift card will be added to your account after purchase.
            </p>
          </div>
        )}
        <motion.button
          className="w-full font-bold py-3 px-4 rounded-lg text-lg"
          style={{
            backgroundColor: design.redeemButtonColor,
            color: design.redeemButtonTextColor,
          }}
          animate={{
            backgroundColor: design.redeemButtonColor,
            color: design.redeemButtonTextColor,
          }}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          {design.redeemButtonText}
        </motion.button>
      </div>
    </div>
  );
};

export default NewGiftCardPreview;
