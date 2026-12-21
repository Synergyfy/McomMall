/**
 * Shared image resolution for public marketing cards (gift cards, vouchers and
 * coupons). Different entities store their artwork under different field names:
 * gift card templates use `backgroundImageUrl`, while voucher and coupon
 * products use `backgroundImage`. Public listing pages should always agree with
 * what the business owner uploaded.
 */
export interface CardImageFields {
  backgroundImageUrl?: unknown;
  backgroundImage?: unknown;
  imageUrl?: unknown;
  image?: unknown;
  media?: unknown;
  fileUrls?: unknown;
}

const PLACEHOLDER_PATTERNS = [
  /\/placeholder\.png(?:$|\?)/i,
  /placehold\.co/i,
  /dummyimage\.com/i,
  /via\.placeholder\.com/i,
];

export function isUsableImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function resolveCardImage(
  item: CardImageFields | null | undefined,
): string | undefined {
  if (!item) return undefined;

  const media = Array.isArray(item.media) ? item.media : [];
  const fileUrls = Array.isArray(item.fileUrls) ? item.fileUrls : [];

  const candidates: unknown[] = [
    item.backgroundImageUrl,
    item.backgroundImage,
    item.imageUrl,
    item.image,
    ...media,
    ...fileUrls,
  ];

  return candidates.find(isUsableImageUrl);
}
