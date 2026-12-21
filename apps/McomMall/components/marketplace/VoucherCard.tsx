'use client';

import Link from 'next/link';
import { Copy, Check, ShieldCheck, Tag, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PromotionalItem } from '@/lib/listing-data';
import { resolveCardImage } from '@/lib/card-image';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { CouponTicketSplit, CouponTicketFull } from '@/components/ui/CouponTicketCard';

interface VoucherCardProps {
    voucher: PromotionalItem;
    viewMode?: 'grid' | 'list';
    type?: 'vouchers' | 'coupons';
}

const VoucherWatermark = () => (
    <div className="absolute inset-0 flex items-center justify-center opacity-[0.03] pointer-events-none overflow-hidden">
        <span className="text-[6rem] sm:text-[8rem] font-black uppercase rotate-[-15deg] select-none translate-x-8 translate-y-4 text-neutral-900">Voucher</span>
    </div>
);

export default function VoucherCard({ voucher, viewMode = 'grid', type = 'vouchers' }: VoucherCardProps) {
    const [copied, setCopied] = useState(false);

    const discountPercentage = voucher.discountedPrice
        ? Math.round(((voucher.price - voucher.discountedPrice) / voucher.price) * 100)
        : 0;

    const voucherCode = `SAVE${discountPercentage}`;
    const price = voucher.discountedPrice || voucher.price || 0;
    const backgroundImage = resolveCardImage(voucher);
    const rawTextColor = voucher.textColor?.trim();
    const voucherTextColor =
        rawTextColor && /^#[0-9a-f]{3,8}$/i.test(rawTextColor)
            ? rawTextColor
            : undefined;
    const voucherDescription =
        voucher.description ||
        "Official marketplace voucher for premium services and products.";

    // Expiry calculation
    const getExpiryDisplay = () => {
        if (type === 'vouchers' && voucher.expiryDays) {
            return `${voucher.expiryDays} DAYS`;
        }

        if (type === 'coupons' && voucher.expiryDate) {
            const dateStr = String(voucher.expiryDate).trim();

            // Check if it's a numeric string (e.g. "22") indicating days from now
            if (/^\d+$/.test(dateStr)) {
                const days = parseInt(dateStr, 10);
                const date = new Date();
                date.setDate(date.getDate() + days);
                const formattedDate = date
                    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                    .toUpperCase();
                return `${formattedDate} (${days} DAYS)`;
            }

            try {
                const date = new Date(dateStr);
                if (!isNaN(date.getTime())) {
                    return date
                        .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                        .toUpperCase();
                }
            } catch (e) {
                // Return original string if it's not a valid date
                return dateStr.toUpperCase();
            }
        }

        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + 30);
        return expiryDate
            .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            .toUpperCase();
    };

    const formattedExpiry = getExpiryDisplay();

    const handleCopyCode = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        navigator.clipboard.writeText(voucherCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const faceValue = `£${Number(voucher.price || 0).toFixed(2)}`;
    const salePrice = `£${Number(voucher.discountedPrice || voucher.price || 0).toFixed(2)}`;
    const valueLabel = faceValue;

    // --- COUPON DESIGN (Keep as Ticket) ---
    if (type === 'coupons') {
        if (viewMode === 'list') {
            return (
                <Link href={voucher.link || `/coupons/${voucher.id}`} className="block">
                    <CouponTicketFull
                        title={voucher.title}
                        subtitle="Coupon Voucher"
                        valueLabel={valueLabel}
                        validUntil={formattedExpiry}
                        footerText="mcommall.com"
                        backgroundImage={backgroundImage}
                    >
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleCopyCode}
                            className="rounded-xl border-blue-200 hover:border-[#2563eb] hover:text-[#2563eb] font-bold text-xs h-9 px-4"
                        >
                            {copied ? <><Check size={12} className="mr-1" /> COPIED!</> : <><Copy size={12} className="mr-1" /> COPY CODE</>}
                        </Button>
                    </CouponTicketFull>
                </Link>
            );
        }

        return (
            <Link href={voucher.link || `/coupons/${voucher.id}`} className="block h-full">
                <CouponTicketSplit
                    title={voucher.title}
                    subtitle="Coupon Voucher"
                    valueLabel={valueLabel}
                    validUntil={formattedExpiry}
                    footerText="mcommall.com"
                    barcodeId={voucherCode}
                    showStars
                    backgroundImage={backgroundImage}
                    textColor={voucherTextColor}
                >
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleCopyCode}
                        className="w-full rounded-xl border-blue-200 hover:border-[#2563eb] hover:text-[#2563eb] font-bold text-xs h-9"
                    >
                        {copied ? 'COPIED!' : `CODE: ${voucherCode}`}
                    </Button>
                </CouponTicketSplit>
            </Link>
        );
    }

    // --- VOUCHER DESIGN (Dashboard Style) ---
    const isList = viewMode === 'list';

    return (
        <Link href={voucher.link || `/vouchers/${voucher.id}`} className="block h-full">
            <motion.div
                whileHover={{ y: -3 }}
                className={cn(
                    "group relative flex overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-md transition-shadow duration-300 hover:shadow-xl",
                    isList ? "min-h-[176px]" : "h-full min-h-[160px]"
                )}
            >
                {/* Left Section (Dark) */}
                <div className={cn(
                    "relative flex shrink-0 flex-col items-center justify-center overflow-hidden bg-neutral-900",
                    isList ? "w-32 p-4 sm:w-48" : "w-[26%] min-w-[64px] max-w-[88px] p-2.5"
                )}>
                    {backgroundImage && (
                        <img
                            src={backgroundImage}
                            alt=""
                            className="absolute inset-0 h-full w-full object-cover opacity-85"
                        />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/50 to-black/88" />

                    {/* Value Badge */}
                    <div className="relative z-10 flex flex-col items-center gap-2">
                        <div className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-[3px] border-white/20 bg-red-600 shadow-xl">
                            <span className="text-[10px] sm:text-[11px] font-black leading-none text-white drop-shadow">{valueLabel}</span>
                        </div>
                        <div className="flex items-center gap-1 text-[7px] font-bold uppercase tracking-[0.16em] text-white/70">
                            <ShieldCheck size={11} /> Secure
                        </div>
                    </div>
                </div>

                {/* Right Section (Light) */}
                <div className={cn(
                    "relative flex min-w-0 flex-1 flex-col justify-between overflow-hidden bg-white",
                    isList ? "p-5 pl-6 sm:p-6 sm:pl-8" : "p-3 pl-3.5 sm:p-4"
                )}>
                    {backgroundImage && (
                        <>
                            <img
                                src={backgroundImage}
                                alt=""
                                className="absolute inset-0 h-full w-full object-cover opacity-75"
                            />
                            <div className="absolute inset-0 bg-gradient-to-br from-white/90 via-white/65 to-white/35" />
                        </>
                    )}
                    <VoucherWatermark />

                    <div className="relative z-10 flex items-start justify-between gap-2">
                        <p className="min-w-0 flex-1 truncate text-[9px] font-black uppercase tracking-[0.14em] text-gray-500 sm:text-[10px]">
                            {voucher.title}
                        </p>
                        <span className="hidden min-w-0 max-w-[55%] shrink-0 items-center gap-1 overflow-hidden rounded-full border border-orange-100 bg-orange-50 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-orange-600 sm:flex">
                            <Clock size={9} className="shrink-0" />
                            <span className="truncate">{formattedExpiry}</span>
                        </span>
                    </div>

                    <div className="relative z-10 my-1 min-w-0">
                        <h2
                            className={cn(
                                "font-black uppercase leading-none tracking-tight text-gray-900",
                                isList ? "text-2xl sm:text-3xl" : "text-lg sm:text-xl"
                            )}
                            style={voucherTextColor ? { color: voucherTextColor } : undefined}
                        >VOUCHER</h2>
                        <p className={cn(
                            "mt-1 line-clamp-2 font-medium leading-snug text-gray-600",
                            isList ? "text-xs" : "hidden text-[9px] sm:block"
                        )}>
                            {voucherDescription}
                        </p>
                    </div>

                    <div className="relative z-10 flex items-center gap-2">
                        {isList && (
                            <span className="rounded-full border-2 border-gray-900 px-3 py-1 text-[8px] font-black uppercase tracking-widest text-gray-900">
                                MCOMMALL
                            </span>
                        )}
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleCopyCode}
                            className={cn(
                                "rounded-lg border-red-100 px-2 font-bold text-[10px] transition-colors hover:border-red-600 hover:text-red-600",
                                isList ? "h-9 text-xs" : "h-8 w-full"
                            )}
                        >
                            {copied ? <Check size={13} className="mr-1 shrink-0" /> : <Tag size={13} className="mr-1 shrink-0" />}
                            <span className="min-w-0 truncate">
                                {copied ? 'COPIED' : <><span className="hidden sm:inline">BUY FOR </span>{salePrice}</>}
                            </span>
                        </Button>
                    </div>
                </div>
            </motion.div>
        </Link>
    );
}

// Utility for VoucherCard
function cn(...inputs: any[]) {
    return inputs.filter(Boolean).join(' ');
}
