'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Cropper, { Area, Point } from 'react-easy-crop';
import {
  Crop as CropIcon,
  Image as ImageIcon,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { cropSourceToFile } from '@/lib/image-crop';

export interface ImageCropAspectOption {
  label: string;
  value: number | null;
}

export interface ImageCropDialogProps {
  open: boolean;
  /** Blob/data/https URL of the image being cropped. */
  src: string | null;
  /** Original file name, used for the cropped file. */
  fileName?: string;
  /** Original MIME type, used to pick the output format. */
  mimeType?: string;
  /** Initial aspect ratio. Omit to start at the image's natural ratio. */
  aspect?: number;
  /**
   * Show the aspect-ratio quick picker. Defaults to true when no fixed aspect
   * is supplied, and false when `aspect` is set.
   */
  showAspectOptions?: boolean;
  /** Custom aspect presets. */
  aspectOptions?: ImageCropAspectOption[];
  /** Round crop overlay (output is still a square/rectangle image). */
  cropShape?: 'rect' | 'round';
  title?: string;
  description?: string;
  /** Largest output side in pixels. Defaults to 2400. */
  maxDimension?: number;
  /** JPEG/WEBP quality between 0 and 1. Defaults to 0.9. */
  quality?: number;
  /**
   * Called with the cropped file. The dialog closes itself after the file has
   * been produced, so callers can upload immediately afterwards.
   */
  onCrop: (file: File) => void;
  /** Called when the user chooses to keep their original image. */
  onUseOriginal?: () => void;
  /** Called on cancel, backdrop click or Escape. */
  onClose: () => void;
}

const DEFAULT_ASPECTS: ImageCropAspectOption[] = [
  { label: 'Original', value: null },
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '16:9', value: 16 / 9 },
  { label: '3:2', value: 3 / 2 },
];

export function ImageCropDialog({
  open,
  src,
  fileName = 'image',
  mimeType,
  aspect,
  showAspectOptions,
  aspectOptions = DEFAULT_ASPECTS,
  cropShape = 'rect',
  title = 'Crop image',
  description = 'Pinch or scroll to zoom, then drag to position the crop.',
  maxDimension,
  quality,
  onCrop,
  onUseOriginal,
  onClose,
}: ImageCropDialogProps) {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [pixels, setPixels] = useState<Area | null>(null);
  const [activeAspect, setActiveAspect] = useState<number>(aspect ?? 1);
  const [mediaAspect, setMediaAspect] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Tracks whether the user explicitly picked a ratio. Needed so a late
  // "media loaded" event does not override their choice.
  const userChoseAspect = useRef(false);

  useEffect(() => {
    if (!open) return;
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setPixels(null);
    setMediaAspect(null);
    setActiveAspect(aspect ?? 1);
    userChoseAspect.current = aspect !== undefined;
    setIsProcessing(false);
  }, [open, src, aspect]);

  const onCropComplete = useCallback((_area: Area, areaPixels: Area) => {
    setPixels(areaPixels);
  }, []);

  const onMediaLoaded = useCallback(
    (mediaSize: { naturalWidth: number; naturalHeight: number }) => {
      if (!mediaSize?.naturalWidth || !mediaSize?.naturalHeight) return;
      const natural = mediaSize.naturalWidth / mediaSize.naturalHeight;
      setMediaAspect(natural);
      if (!userChoseAspect.current) {
        setActiveAspect(natural);
      }
    },
    [],
  );

  const aspectChoices = useMemo(() => {
    const shouldShow = showAspectOptions ?? aspect === undefined;
    if (!shouldShow) return [];
    return aspectOptions.map((option) => ({
      ...option,
      value: option.value ?? mediaAspect ?? 1,
    }));
  }, [aspect, aspectOptions, mediaAspect, showAspectOptions]);

  const handleAspectChange = (value: number) => {
    userChoseAspect.current = true;
    setActiveAspect(value);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  };

  const handleReset = () => {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  };

  const handleSave = async () => {
    if (!src || !pixels || isProcessing) return;

    setIsProcessing(true);
    try {
      const file = await cropSourceToFile(src, pixels, {
        fileName,
        mimeType,
        maxDimension,
        quality,
        crossOrigin: /^https?:/i.test(src),
      });
      onCrop(file);
    } catch (error) {
      console.error('Image crop failed:', error);
      toast.error(
        error instanceof Error
          ? error.message
          : 'We could not crop that image. Please try again.',
      );
      setIsProcessing(false);
    }
  };

  const handleClose = () => {
    if (isProcessing) return;
    onClose();
  };

  const handleUseOriginal = () => {
    if (isProcessing || !onUseOriginal) return;
    onUseOriginal();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent
        showCloseButton
        className={cn(
          // Mobile: edge-to-edge, no scrolling surprises with the address bar.
          'flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 p-0',
          // Desktop: comfortable dialog.
          'sm:top-1/2 sm:left-1/2 sm:h-[min(90dvh,760px)] sm:max-h-[min(90dvh,760px)] sm:w-[min(94vw,760px)] sm:max-w-[760px] sm:rounded-2xl sm:border',
        )}
      >
        <header className="flex shrink-0 items-start gap-3 border-b border-border px-4 py-3 pr-12 sm:px-6 sm:py-4">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
            <CropIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <DialogTitle className="text-base font-semibold sm:text-lg">
              {title}
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              {description}
            </DialogDescription>
          </div>
        </header>

        <div className="relative min-h-[max(160px,30vh)] flex-1 touch-none bg-[radial-gradient(circle_at_1px_1px,rgba(148,163,184,0.28)_1px,transparent_0)] [background-size:16px_16px]">
          {src ? (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              aspect={activeAspect}
              cropShape={cropShape}
              showGrid
              minZoom={1}
              maxZoom={4}
              objectFit="contain"
              onCropChange={setCrop}
              onCropComplete={onCropComplete}
              onZoomChange={setZoom}
              onMediaLoaded={onMediaLoaded}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
              <ImageIcon className="h-8 w-8" />
              <p className="text-sm">No image selected</p>
            </div>
          )}
        </div>

        <div className="shrink-0 space-y-3 border-t border-border bg-background px-4 py-3 sm:px-6 sm:py-4">
          {aspectChoices.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <span className="shrink-0 text-xs font-medium text-muted-foreground">
                Ratio
              </span>
              {aspectChoices.map((option) => {
                const selected =
                  Math.abs(activeAspect - option.value) < 0.001;
                return (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => handleAspectChange(option.value)}
                    className={cn(
                      'shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                      selected
                        ? 'border-orange-500 bg-orange-500 text-white'
                        : 'border-border bg-background text-muted-foreground hover:border-orange-300 hover:text-foreground',
                    )}
                    aria-pressed={selected}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setZoom((value) => Math.max(1, value - 0.2))}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-muted disabled:opacity-40 sm:h-8 sm:w-8"
              aria-label="Zoom out"
              disabled={zoom <= 1}
            >
              <Minus className="h-4 w-4" />
            </button>
            <Slider
              value={[zoom]}
              min={1}
              max={4}
              step={0.05}
              onValueChange={(value) => setZoom(value[0] ?? 1)}
              aria-label="Zoom"
              className="flex-1"
            />
            <button
              type="button"
              onClick={() => setZoom((value) => Math.min(4, value + 0.2))}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-muted disabled:opacity-40 sm:h-8 sm:w-8"
              aria-label="Zoom in"
              disabled={zoom >= 4}
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-muted sm:h-8 sm:w-8"
              aria-label="Reset crop position and zoom"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col-reverse gap-2 pb-[env(safe-area-inset-bottom)] sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isProcessing}
              className="h-11 w-full sm:h-10 sm:w-auto"
            >
              Cancel
            </Button>
            {onUseOriginal && (
              <Button
                type="button"
                variant="secondary"
                onClick={handleUseOriginal}
                disabled={isProcessing}
                className="h-11 w-full sm:h-10 sm:w-auto"
              >
                Keep original
              </Button>
            )}
            <Button
              type="button"
              onClick={handleSave}
              disabled={!src || !pixels || isProcessing}
              className="h-11 w-full bg-orange-600 text-white hover:bg-orange-700 sm:h-10 sm:w-auto"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Cropping…
                </>
              ) : (
                <>
                  <CropIcon className="mr-2 h-4 w-4" />
                  Crop & use
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ImageCropDialog;
