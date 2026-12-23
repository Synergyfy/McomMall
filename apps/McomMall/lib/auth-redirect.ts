/**
 * Normalise a callback/redirect value into a same-origin relative path.
 *
 * Auth pages can receive either a relative path or an absolute URL (e.g. the
 * current page URL) in `callbackUrl`. Only the path/search/hash are ever kept,
 * so these values can never be used as an open redirect.
 */
export function toSafeRelativePath(
  value: string | null | undefined
): string | null {
  if (!value) return null;

  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('//')) return null;

  const isAbsolute = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  if (isAbsolute && !/^https?:\/\//i.test(trimmed)) return null;

  try {
    const url = isAbsolute
      ? new URL(trimmed)
      : new URL(trimmed, 'http://mcom.local');
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
