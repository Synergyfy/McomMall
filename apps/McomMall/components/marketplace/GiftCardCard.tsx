'use client';

import Link from 'next/link';
import { Gift, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { resolveCardImage } from '@/lib/card-image';
import { cn } from '@/lib/utils';
import { PromotionalItem } from '@/lib/listing-data';
import { useState, useEffect } from 'react';

interface GiftCardCardProps {
    giftCard: PromotionalItem;
    viewMode?: 'grid' | 'list';
    hidePrice?: boolean;
}

const gradientThemes = [
    'from-amber-400 via-orange-400 to-rose-500', // Gold/Orange (Primary)
    'from-orange-400 via-amber-500 to-yellow-500', // Amber
    'from-rose-400 via-orange-400 to-amber-500', // Rose Gold
    'from-slate-300 via-gray-300 to-zinc-400', // Silver
];

const GoldenRibbon = () => (
    <div className="absolute bottom-[20%] left-0 w-full h-2 z-10">
        <div className="w-full h-full bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-600 shadow-md" />
    </div>
);

const GoldenBow = () => (
    <div className="absolute bottom-[20%] left-1/2 -translate-x-1/2 -translate-y-[calc(50%-4px)] z-20 scale-[0.6]">
        <div className="relative w-12 h-8 flex items-center justify-center">
            <div className="absolute -left-1 w-6 h-6 border-2 border-yellow-500 rounded-full bg-gradient-to-br from-amber-400 to-yellow-600 rotate-[-15deg]" />
            <div className="absolute -right-1 w-6 h-6 border-2 border-yellow-500 rounded-full bg-gradient-to-bl from-amber-400 to-yellow-600 rotate-[15deg]" />
            <div className="relative w-3 h-3 rounded-full bg-gradient-to-br from-yellow-300 via-amber-500 to-yellow-600 border border-yellow-200 z-10" />
        </div>
    </div>
);

export default function GiftCardCard({ giftCard, viewMode = 'grid', hidePrice = false }: GiftCardCardProps) {
    const [localLogo, setLocalLogo] = useState<string | null>(null);

    useEffect(() => {
        if (giftCard.id) {
            const storedLogo = localStorage.getItem(`gift-card-logo-${giftCard.id}`);
            if (storedLogo) {
                setLocalLogo(storedLogo);
            }
        }
    }, [giftCard.id]);

    const backgroundImage = resolveCardImage(giftCard);
    const logo = giftCard.logoUrl || localLogo;
    const textColor = giftCard.textColor || undefined;
    const backgroundColor = giftCard.backgroundColor || undefined;

    // Select gradient based on ID (fallback when the owner has not uploaded artwork)
    const idNum = typeof giftCard.id === 'number'
        ? giftCard.id
        : String(giftCard.id).split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const gradientIndex = idNum % gradientThemes.length;
    const gradientClass = gradientThemes[gradientIndex];

    const hasMultipleAmounts = giftCard.fixedAmounts && giftCard.fixedAmounts.length > 1;
    const minPrice = giftCard.fixedAmounts && giftCard.fixedAmounts.length > 0
        ? Math.min(...giftCard.fixedAmounts)
        : giftCard.price || 0;

    const logoBadge = logo ? (
        <div className="w-7 h-7 sm:w-10 sm:h-10 bg-white shadow-sm rounded-md p-0.5 sm:p-1 flex items-center justify-center shrink-0">
            <img src={logo} alt="" className="max-w-full max-h-full object-contain mix-blend-multiply" />
        </div>
    ) : (
        <Sparkles className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-yellow-300" />
    );

    const cardVisual = (
        <div
            className={cn(
                'relative w-full h-full rounded-2xl shadow-xl p-3 sm:p-4 overflow-hidden transition-all duration-500 group-hover:scale-[1.02]',
                !backgroundImage && 'bg-gradient-to-br',
                !backgroundImage && !backgroundColor && gradientClass,
            )}
            style={!backgroundImage && backgroundColor ? { backgroundColor } : undefined}
        >
            {backgroundImage ? (
                <>
                    <img
                        src={backgroundImage}
                        alt={giftCard.title}
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/35" />

                    <div className="relative z-30 h-full flex flex-col justify-between text-white">
                        <div className="flex justify-between items-start gap-1.5 sm:gap-2">
                            <span className="rounded-full bg-black/35 px-1.5 sm:px-2.5 py-0.5 sm:py-1 text-[7px] sm:text-[9px] font-black uppercase tracking-[0.1em] sm:tracking-[0.18em] text-white ring-1 ring-white/25 backdrop-blur-sm">
                                Gift Card
                            </span>
                            {logoBadge}
                        </div>
                        <div className="min-w-0">
                            <h3
                                className="text-sm sm:text-lg md:text-xl font-black leading-tight tracking-tight line-clamp-2 break-words drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]"
                                style={textColor ? { color: textColor } : undefined}
                            >
                                {giftCard.title}
                            </h3>
                        </div>
                    </div>
                </>
            ) : (
                <>
                    <GoldenRibbon />
                    <GoldenBow />

                    {/* Brand Name Overlay */}
                    <div className="absolute inset-x-2 top-8 bottom-7 z-20 flex items-center justify-center sm:top-10 sm:bottom-8">
                        <div className="text-center group-hover:scale-105 transition-transform duration-500 max-w-full px-1 sm:px-3">
                            <h2
                                className="text-sm sm:text-xl md:text-2xl font-black text-white/90 tracking-[0.04em] sm:tracking-[0.12em] uppercase drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)] line-clamp-2 break-words leading-tight"
                                style={textColor ? { color: textColor } : undefined}
                            >
                                {giftCard.title}
                            </h2>
                            <div className="h-0.5 w-8 sm:w-10 bg-gradient-to-r from-transparent via-yellow-400 to-transparent mx-auto mt-1.5 sm:mt-2 rounded-full opacity-60" />
                        </div>
                    </div>

                    {/* Card content */}
                    <div className="relative z-30 h-full flex flex-col justify-between text-white">
                        <div className="flex justify-between items-start gap-1.5 sm:gap-2">
                            <h4
                                className="text-[11px] sm:text-xl font-black italic text-yellow-400"
                                style={textColor ? { color: textColor } : undefined}
                            >
                                GIFT <span className="text-yellow-300">CARD</span>
                            </h4>
                            {logoBadge}
                        </div>

                        <div>
                            <div className="font-mono text-[10px] sm:text-xs tracking-wider text-white/80">
                                •••• •••• ••••
                            </div>
                        </div>
                    </div>

                    {/* Glare effect */}
                    <div className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/20 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity duration-700" />
                </>
            )}
        </div>
    );

    if (viewMode === 'list') {
        return (
            <Link href={giftCard.link || `/gift-cards/${giftCard.id}`} className="block">
                <div className="group relative bg-white rounded-2xl overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300 border border-gray-100">
                    <div className="flex flex-col sm:flex-row">
                        {/* Left - Gift Card Visual */}
                        <div className="relative w-full sm:w-80 h-48 flex-shrink-0 p-4 bg-gradient-to-br from-gray-50 to-gray-100">
                            {cardVisual}
                        </div>

                        {/* Right - Details */}
                        <div className="flex-1 p-6 flex flex-col justify-center">
                            <Badge className="bg-gradient-to-r from-yellow-500 to-amber-600 text-white border-0 w-fit mb-4">
                                <Gift className="w-3 h-3 mr-1" />
                                Premium Gift Card
                            </Badge>

                            {!hidePrice && (
                                <div className="flex items-baseline gap-2">
                                    {hasMultipleAmounts && (
                                        <span className="text-sm text-gray-500">From</span>
                                    )}
                                    <span className="text-3xl font-black bg-gradient-to-r from-yellow-600 to-amber-600 bg-clip-text text-transparent">
                                        £{Number(minPrice).toFixed(2)}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </Link>
        );
    }

    // Grid View
    return (
        <Link href={giftCard.link || `/gift-cards/${giftCard.id}`} className="block h-full">
            <div className="group relative bg-white rounded-2xl sm:rounded-3xl overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300 h-full flex flex-col border border-gray-100 hover:scale-[1.02]">
                {/* Gift Card Visual */}
                <div className="relative h-44 p-3 bg-gradient-to-br from-gray-50 to-gray-100 overflow-hidden">
                    {cardVisual}
                </div>

                {/* Details Section */}
                {!hidePrice && (
                    <div className="p-3 mt-auto sm:p-4">
                        <div className="flex items-baseline gap-1 justify-center">
                            {hasMultipleAmounts && (
                                <span className="text-xs text-gray-500">From</span>
                            )}
                            <span className="text-lg sm:text-xl md:text-2xl font-black bg-gradient-to-r from-orange-600 to-amber-600 bg-clip-text text-transparent">
                                £{Number(minPrice).toFixed(2)}
                            </span>
                        </div>
                    </div>
                )}

                {/* Decorative corner accent */}
                <div className="absolute top-0 right-0 w-16 h-16 bg-gradient-to-br from-orange-400/20 to-transparent rounded-bl-full pointer-events-none" />
            </div>
        </Link>
    );
}
