"use client";

import { motion } from "framer-motion";
import GiftCardEmail, {
  GiftCardEmailFormData,
} from "./GiftCardEmail";
import { formatMoney } from "@/lib/utils";

interface NewGiftCardPreviewProps {
  formData: GiftCardEmailFormData;
}

const NewGiftCardPreview = ({ formData }: NewGiftCardPreviewProps) => {
  const senderName =
    formData.senderName?.trim() ||
    formData.businessName?.trim() ||
    "MCOM Mall";

  return (
    <motion.div
      className="mx-auto w-full max-w-md"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="overflow-hidden rounded-3xl border border-black/5 bg-white shadow-[0_18px_50px_rgba(28,20,13,0.10)]">
        <div
          className="px-5 py-5 text-center text-white"
          style={{
            background: "linear-gradient(135deg, #f97316 0%, #7c2d12 100%)",
          }}
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/80">
            MCOM MALL
          </p>
          <h3 className="mt-1.5 text-lg font-extrabold leading-tight sm:text-xl">
            You received a gift card 🎁
          </h3>
          <p className="mt-1 text-xs text-white/85">
            {formatMoney(formData.amount)} from {senderName}
          </p>
        </div>

        <div className="bg-[#f4f1ec] p-3 sm:p-5">
          <div className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
            <GiftCardEmail formData={formData} preview />
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default NewGiftCardPreview;
