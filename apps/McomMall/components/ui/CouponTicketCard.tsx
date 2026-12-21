'use client';

import React from 'react';
import { cn } from '@/lib/utils';

// --- Barcode SVG (decorative, scales to its container) ---
export const BarcodeDecor = ({ className }: { className?: string }) => {
    const bars = [3, 1, 2, 1, 3, 1, 1, 2, 1, 3, 1, 2, 1, 1, 3, 1, 2, 1, 3, 1, 1, 2, 1, 3];
    let cursor = 0;
    return (
        <svg
            viewBox="0 0 78 24"
            preserveAspectRatio="none"
            aria-hidden="true"
            className={cn('h-6 w-full', className)}
        >
            {bars.map((w, i) => {
                const x = cursor;
                cursor += w + 1.5;
                const height = 14 + ((i * 7) % 10);
                return (
                    <rect
                        key={i}
                        x={x}
                        y={24 - height}
                        width={w}
                        height={height}
                        rx={0.4}
                        fill="#1a3a6b"
                    />
                );
            })}
        </svg>
    );
};

// --- Stars Decoration ---
export const StarDecor = ({ count = 3, className }: { count?: number; className?: string }) => (
    <div className={cn('flex items-center gap-1', className)}>
        {Array.from({ length: count }).map((_, i) => (
            <svg key={i} width="12" height="12" viewBox="0 0 24 24" fill="#2563eb" xmlns="http://www.w3.org/2000/svg">
                <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
            </svg>
        ))}
    </div>
);

// --- Perforated Edge (scallop dots) ---
export const PerforatedEdge = ({ orientation = 'horizontal', className }: { orientation?: 'horizontal' | 'vertical'; className?: string }) => {
    const dots = Array.from({ length: 18 });
    if (orientation === 'vertical') {
        return (
            <div className={cn('flex flex-col items-center justify-around h-full py-2', className)}>
                {dots.map((_, i) => (
                    <div key={i} className="w-2 h-2 rounded-full bg-[#cde4f8]" />
                ))}
            </div>
        );
    }
    return (
        <div className={cn('flex items-center justify-around w-full px-2', className)}>
            {dots.map((_, i) => (
                <div key={i} className="w-2 h-2 rounded-full bg-[#cde4f8]" />
            ))}
        </div>
    );
};

// ------------------------------------------------------------------
// STYLE A: Full-width dark blue ticket (left card from image)
// ------------------------------------------------------------------
interface CouponTicketFullProps {
    title: string;
    subtitle?: string;
    valueLabel: string;    // e.g. "75%" or "£25"
    validUntil?: string;   // e.g. "12 DEC 2024"
    footerText?: string;   // e.g. "www.loremipsum.com"
    backgroundImage?: string | null;
    className?: string;
    children?: React.ReactNode; // action buttons etc.
}

export const CouponTicketFull: React.FC<CouponTicketFullProps> = ({
    title,
    subtitle,
    valueLabel,
    validUntil = 'No Expiry',
    footerText,
    backgroundImage,
    className,
    children,
}) => {
    return (
        <div className={cn('relative w-full', className)}>
            <div className="relative overflow-hidden rounded-2xl shadow-xl bg-[#1a3a6b] text-white select-none">
                {backgroundImage && (
                    <>
                        <img
                            src={backgroundImage}
                            alt=""
                            className="absolute inset-0 h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-br from-[#0a1e3f]/88 via-[#1a3a6b]/82 to-[#0d2550]/92" />
                    </>
                )}

                <div className="relative z-10">
                {/* Top perforated edge */}
                <div className="py-1.5 border-b border-dashed border-blue-400/40">
                    <PerforatedEdge orientation="horizontal" className="[&>div]:bg-[#0d2550]" />
                </div>

                {/* Main content */}
                <div className="flex items-stretch h-[130px]">
                    {/* Value badge area */}
                    <div className={cn(
                        'flex-shrink-0 flex items-center justify-center w-28 p-4',
                        backgroundImage ? 'bg-[#2563eb]/88 backdrop-blur-[2px]' : 'bg-[#2563eb]'
                    )}>
                        <div className="text-center">
                            <span className="text-3xl font-black leading-none block">{valueLabel}</span>
                        </div>
                    </div>

                    {/* Title section */}
                    <div className="flex-1 flex flex-col justify-center px-5 py-4 border-l border-blue-400/20 overflow-hidden">
                        <h3 className="text-xl font-black uppercase tracking-tight leading-tight line-clamp-2 mb-1">{title}</h3>
                        {subtitle && (
                            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200">{subtitle}</p>
                        )}
                    </div>
                </div>

                {/* Footer band */}
                <div className={cn(
                    'border-t border-dashed border-blue-400/40 px-5 py-3 flex items-center justify-between',
                    backgroundImage ? 'bg-[#0d2550]/85 backdrop-blur-[2px]' : 'bg-[#0d2550]'
                )}>
                    <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-blue-300">
                            Valid Until: <span className="text-white ml-1">{validUntil}</span>
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        {[...Array(6)].map((_, i) => (
                            <div key={i} className="w-1 h-1 rounded-full bg-blue-400" />
                        ))}
                    </div>
                    {footerText && (
                        <p className="text-[9px] font-bold text-blue-300 uppercase tracking-wide">{footerText}</p>
                    )}
                </div>

                {/* Bottom perforated edge */}
                <div className="py-1.5 border-t border-dashed border-blue-400/40">
                    <PerforatedEdge orientation="horizontal" className="[&>div]:bg-[#0d2550]" />
                </div>
                </div>
            </div>

            {/* Actions below card */}
            {children && <div className="mt-3">{children}</div>}
        </div>
    );
};

// ------------------------------------------------------------------
// STYLE B: Split white/blue ticket with barcode (right card from image)
// ------------------------------------------------------------------
interface CouponTicketSplitProps {
    title: string;
    subtitle?: string;
    valueLabel: string;    // e.g. "75%"
    validUntil?: string;
    footerText?: string;
    barcodeId?: string;    // used as barcode number label
    showStars?: boolean;
    backgroundImage?: string | null;
    textColor?: string | null;
    className?: string;
    children?: React.ReactNode;
}

export const CouponTicketSplit: React.FC<CouponTicketSplitProps> = ({
    title,
    subtitle,
    valueLabel,
    validUntil = 'No Expiry',
    footerText,
    barcodeId,
    showStars = true,
    backgroundImage,
    textColor,
    className,
    children,
}) => {
    const rawTextColor = textColor?.trim();
    const headingColor =
        rawTextColor && /^#[0-9a-f]{3,8}$/i.test(rawTextColor)
            ? rawTextColor
            : undefined;
    return (
        <div className={cn('relative w-full', className)}>
            <div className="relative overflow-hidden rounded-2xl shadow-xl bg-white border border-blue-100 select-none flex">
                {backgroundImage && (
                    <>
                        <img
                            src={backgroundImage}
                            alt=""
                            className="absolute inset-0 h-full w-full object-cover opacity-75"
                        />
                        <div className="absolute inset-0 bg-gradient-to-br from-white/85 via-white/60 to-white/30" />
                    </>
                )}

                {/* Left notch */}
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-3 h-6 bg-[#cde4f8] rounded-r-full z-10" />
                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-6 bg-[#cde4f8] rounded-l-full z-10" />

                {/* Top perforated edge */}
                <div className="absolute top-0 left-0 right-0 py-1 border-b border-dashed border-blue-200 z-10">
                    <PerforatedEdge orientation="horizontal" className="[&>div]:h-1.5 [&>div]:w-1.5" />
                </div>

                {/* Main split layout */}
                <div className="relative z-10 flex w-full pt-4 pb-4 h-[136px] overflow-hidden">
                    {/* Left section: title + stars + validity */}
                    <div className="flex min-w-0 flex-1 flex-col justify-between px-3.5 py-1.5 sm:px-4 overflow-hidden">
                        <div className="min-w-0">
                            {showStars && <StarDecor count={3} className="mb-1.5" />}
                            <h3
                                className="text-sm sm:text-base font-black uppercase text-[#1a3a6b] leading-tight tracking-tight line-clamp-2 break-words"
                                style={headingColor ? { color: headingColor } : undefined}
                            >
                                {title}
                            </h3>
                            {subtitle && (
                                <p className="text-[8px] sm:text-[9px] font-bold uppercase tracking-[0.12em] text-blue-400 mt-0.5 truncate">{subtitle}</p>
                            )}
                        </div>
                        <div className="mt-auto min-w-0">
                            <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-slate-400 leading-tight">
                                Valid Until: <span className="text-[#1a3a6b] ml-0.5">{validUntil}</span>
                            </p>
                            {footerText && (
                                <p className="text-[8px] font-bold text-blue-400 mt-0.5 truncate">{footerText}</p>
                            )}
                        </div>
                    </div>

                    {/* Vertical perforated divider */}
                    <div className="relative w-3 sm:w-4 flex-shrink-0 flex items-center justify-center">
                        <div className="absolute top-0 bottom-0 left-1/2 border-l border-dashed border-blue-200" />
                        <PerforatedEdge orientation="vertical" className="[&>div]:h-1 [&>div]:w-1 [&>div]:bg-blue-100 relative z-10" />
                    </div>

                    {/* Right section: value badge + barcode */}
                    <div className="flex-shrink-0 w-[30%] min-w-[76px] max-w-[104px] flex flex-col items-center justify-between py-1 px-2 sm:px-2.5">
                        <div className="bg-[#2563eb] rounded-lg px-1.5 py-1.5 text-center mb-2 w-full">
                            <span className="text-lg sm:text-xl font-black text-white leading-none block">{valueLabel}</span>
                        </div>
                        <BarcodeDecor className="h-6 sm:h-7" />
                        {barcodeId && (
                            <p className="text-[7px] font-mono text-slate-400 mt-0.5 tracking-widest truncate max-w-full">{barcodeId.slice(0, 12)}</p>
                        )}
                    </div>
                </div>

                {/* Bottom perforated edge */}
                <div className="absolute bottom-0 left-0 right-0 py-1 border-t border-dashed border-blue-200 z-10">
                    <PerforatedEdge orientation="horizontal" className="[&>div]:h-1.5 [&>div]:w-1.5" />
                </div>
            </div>

            {/* Actions below card */}
            {children && <div className="mt-3">{children}</div>}
        </div>
    );
};
