/**
 * Image cropping helpers.
 *
 * The crop dialog talks in "pixel crop" coordinates (the area reported by
 * react-easy-crop for the *displayed* image). These helpers turn that area
 * into a real File that can be uploaded.
 */

export interface PixelCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CropToFileOptions {
  /** Original file name, used to keep a sensible name after cropping. */
  fileName?: string;
  /** MIME type of the original file. Used to pick the output format. */
  mimeType?: string;
  /** JPEG/WEBP quality between 0 and 1. Defaults to 0.9. */
  quality?: number;
  /**
   * Largest allowed output side, in pixels. Crops are scaled down to this
   * size so phone photos don't produce 8K uploads. Set to 0 to disable.
   */
  maxDimension?: number;
  /** Fallback returned when the image cannot be decoded/cropped. */
  fallback?: File | null;
  /** Permit cross-origin images (only needed for remote sources). */
  crossOrigin?: boolean;
}

const SUPPORTED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const isImageFile = (file: File | null | undefined): file is File =>
  !!file && file.type.startsWith('image/');

/** Animated GIFs cannot be cropped without losing the animation. */
export const isAnimatedImage = (file: File | null | undefined) =>
  !!file && file.type === 'image/gif';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Wrap a File in a FileList. Several existing forms expect `FileList` because
 * they were written around a native `<input type="file">`. After cropping we
 * only have a File, so this keeps those forms working unchanged.
 */
export function fileListFromFile(file: File): FileList | null {
  if (typeof DataTransfer === 'undefined') return null;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  return transfer.files;
}

/**
 * Read a File out of a react-hook-form value that may be a File, a FileList or
 * an array of files. Returns null for URLs/empty values.
 */
export function extractFile(value: unknown): File | null {
  if (!value) return null;
  if (typeof File !== 'undefined' && value instanceof File) return value;
  if (typeof FileList !== 'undefined' && value instanceof FileList) {
    return value.item(0);
  }
  if (Array.isArray(value)) {
    const first = value[0];
    if (typeof File !== 'undefined' && first instanceof File) return first;
  }
  return null;
}

export function loadImageElement(
  src: string,
  crossOrigin = false,
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Blob/data URLs are same-origin; setting crossOrigin on them is harmless
    // on modern browsers but can confuse older Safari, so only set it remotely.
    if (crossOrigin && /^https?:/i.test(src)) {
      image.crossOrigin = 'anonymous';
    }
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error('We could not read that image. Please try another file.'));
    image.src = src;
  });
}

function outputTypeFor(mimeType?: string): string {
  if (mimeType && SUPPORTED_MIME.has(mimeType)) return mimeType;
  // AVIF/HEIC/SVG and friends are normalised to JPEG, which uploads reliably.
  return 'image/jpeg';
}

function withExtension(fileName: string, mimeType: string): string {
  const base = fileName.replace(/\.[^.]+$/, '') || 'image';
  return `${base}.${EXTENSION_BY_MIME[mimeType] ?? 'jpg'}`;
}

/**
 * Draw the selected crop into a canvas and return it as a File.
 *
 * `src` may be a blob/data URL or an https URL. For remote URLs pass
 * `crossOrigin: true`; if the host does not send CORS headers this throws and
 * the caller can fall back to the original file.
 */
export async function cropSourceToFile(
  src: string,
  crop: PixelCrop,
  options: CropToFileOptions = {},
): Promise<File> {
  const {
    fileName = 'image',
    mimeType,
    quality = 0.9,
    maxDimension = 2400,
    crossOrigin = false,
  } = options;

  if (!crop || crop.width <= 0 || crop.height <= 0) {
    throw new Error('Please select a valid crop area.');
  }

  const image = await loadImageElement(src, crossOrigin);

  const scale =
    maxDimension > 0
      ? Math.min(1, maxDimension / Math.max(crop.width, crop.height))
      : 1;

  const outputWidth = Math.max(1, Math.round(crop.width * scale));
  const outputHeight = Math.max(1, Math.round(crop.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not process this image.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // The browser has already applied EXIF orientation to the decoded image,
  // and react-easy-crop reports coordinates against that decoded image, so a
  // plain drawImage keeps phone photos the right way up.
  ctx.drawImage(
    image,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    outputWidth,
    outputHeight,
  );

  const outputType = outputTypeFor(mimeType);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, outputType, quality);
  });

  if (!blob) throw new Error('Your browser could not process this image.');

  // Some browsers fall back to PNG when they cannot encode the requested type
  // (e.g. WebP in older Safari). Trust the blob's actual type.
  const finalType =
    blob.type && SUPPORTED_MIME.has(blob.type) ? blob.type : outputType;

  return new File([blob], withExtension(fileName, finalType), {
    type: finalType,
    lastModified: Date.now(),
  });
}

export interface CompressImageOptions {
  /** Target maximum output size in bytes. */
  maxBytes: number;
  /** Largest output side in pixels. Defaults to 1600. */
  maxDimension?: number;
  /** Starting JPEG quality between 0 and 1. Defaults to 0.85. */
  quality?: number;
  /** File name used for the compressed output. */
  fileName?: string;
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', quality);
  });
}

/**
 * Resize and re-encode an image in the browser until it fits under `maxBytes`.
 *
 * Large phone photos (3–5 MB+) are normal inputs for gift-card artwork, but
 * sending them raw to a VPS behind nginx (default 1 MB request limit) fails
 * with 413. Compressing first keeps uploads and purchase payloads small.
 */
export async function compressImageToMaxBytes(
  file: File,
  options: CompressImageOptions,
): Promise<File> {
  const src = URL.createObjectURL(file);
  try {
    const image = await loadImageElement(src);
    const maxDimension = options.maxDimension ?? 1600;
    const naturalWidth = image.naturalWidth || maxDimension;
    const naturalHeight = image.naturalHeight || maxDimension;
    const initialScale = Math.min(
      1,
      maxDimension / Math.max(naturalWidth, naturalHeight),
    );

    let width = Math.max(1, Math.round(naturalWidth * initialScale));
    let height = Math.max(1, Math.round(naturalHeight * initialScale));
    let quality = options.quality ?? 0.85;
    let blob: Blob | null = null;

    for (let attempt = 0; attempt < 14; attempt += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Your browser could not process this image.');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      // Flatten transparency onto white when re-encoding as JPEG.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0, width, height);

      blob = await canvasToJpegBlob(canvas, quality);
      if (blob && blob.size <= options.maxBytes) break;

      if (quality > 0.5) {
        quality = Math.max(0.5, quality - 0.1);
      } else if (Math.max(width, height) > 640) {
        width = Math.max(1, Math.round(width * 0.8));
        height = Math.max(1, Math.round(height * 0.8));
        quality = 0.7;
      } else {
        break;
      }
    }

    if (!blob) throw new Error('Your browser could not process this image.');
    if (blob.size > options.maxBytes) {
      if (file.size <= options.maxBytes) return file;
      throw new Error('This image could not be compressed below the upload limit.');
    }

    const base =
      (options.fileName || file.name || 'image')
        .replace(/\.[^.]+$/, '')
        .trim() || 'image';
    return new File([blob], `${base}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(src);
  }
}

/** Crop a local File into a new File. Falls back to the original on failure. */
export async function cropFile(
  file: File,
  crop: PixelCrop,
  options: CropToFileOptions = {},
): Promise<File> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await cropSourceToFile(objectUrl, crop, {
      fileName: file.name,
      mimeType: file.type,
      fallback: file,
      ...options,
    });
  } catch (error) {
    if (options.fallback !== undefined) return options.fallback as File;
    throw error;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
