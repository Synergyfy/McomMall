'use client';

import React from 'react';

type Brand = {
  name: string;
  src: string;
  ratio: number;
  height: number;
};

// Each logo is rendered as a CSS mask painted with the same slate colour, so
// the row stays visually consistent regardless of the original logo colours.
const BRANDS: Brand[] = [
  { name: 'OTTO', src: '/brands/otto.png', ratio: 800 / 264, height: 26 },
  { name: 'Nike', src: '/brands/nike.svg', ratio: 1000 / 356.39, height: 26 },
  { name: 'Sephora', src: '/brands/sephora.svg', ratio: 1000 / 129.6, height: 15 },
  { name: 'Canva', src: '/brands/canva.svg', ratio: 80 / 30, height: 28 },
  { name: 'Target', src: '/brands/target.svg', ratio: 882.86 / 275.61, height: 26 },
  { name: 'ASOS', src: '/brands/asos.svg', ratio: 110.549 / 36.269, height: 25 },
  { name: 'Booking.com', src: '/brands/booking.svg', ratio: 500 / 83.078, height: 18 },
];

function BrandLogo({ brand, scale }: { brand: Brand; scale: number }) {
  return (
    <span
      role="img"
      aria-label={brand.name}
      className="brand-logo-mask block shrink-0 bg-slate-400"
      style={{
        height: `${brand.height * scale}px`,
        width: `${brand.height * brand.ratio * scale}px`,
        WebkitMaskImage: `url(${brand.src})`,
        maskImage: `url(${brand.src})`,
      }}
    />
  );
}

type BrandMarqueeProps = {
  /** Smaller, lower-key row for use inside content pages. */
  compact?: boolean;
};

export default function BrandMarquee({ compact = false }: BrandMarqueeProps) {
  const scale = compact ? 0.78 : 1;
  const itemSpacing = compact
    ? 'mr-8 sm:mr-12 md:mr-16'
    : 'mr-10 sm:mr-16 md:mr-24';

  return (
    <section
      aria-label="Brands available on MCOM"
      className={compact ? 'w-full' : 'w-full pb-14 md:pb-20'}
    >
      <div
        className={`brand-marquee brand-marquee-fade relative w-full overflow-hidden ${
          compact ? 'py-1 opacity-80' : 'py-2'
        }`}
      >
        <div className="brand-marquee-track flex w-max items-center">
          {/* The list is rendered twice so the -50% animation loops seamlessly. */}
          {[0, 1].map(copy => (
            <div
              key={copy}
              className="flex shrink-0 items-center"
              aria-hidden={copy === 1}
            >
              {BRANDS.map(brand => (
                <div
                  key={`${brand.name}-${copy}`}
                  className={`${itemSpacing} flex shrink-0 items-center`}
                >
                  <BrandLogo brand={brand} scale={scale} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
