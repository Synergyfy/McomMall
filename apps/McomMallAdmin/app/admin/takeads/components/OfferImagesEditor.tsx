'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { uploadFile } from '@/lib/upload';
import { useImageCrop } from '@/components/media/ImageCropProvider';

interface OfferImagesEditorProps {
  value: string[];
  onChange: (images: string[]) => void;
  disabled?: boolean;
}

export function OfferImagesEditor({
  value,
  onChange,
  disabled,
}: OfferImagesEditorProps) {
  const { cropImage } = useImageCrop();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');

  const images = value ?? [];

  const addImages = (urls: string[]) => {
    const next = [...images];
    for (const url of urls) {
      if (url && !next.includes(url)) next.push(url);
    }
    onChange(next);
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;

    setIsUploading(true);
    try {
      // Offer images are 16:9 cards, but the user can keep the full image.
      const preparedFiles: File[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const prepared = await cropImage(file, {
          aspect: 16 / 9,
          showAspectOptions: true,
          title: 'Crop offer image',
          description: 'Choose a ratio or keep the full image.',
          maxDimension: 2000,
        });
        if (prepared) preparedFiles.push(prepared);
      }

      if (!preparedFiles.length) return;

      const uploaded = await Promise.all(
        preparedFiles.map((file) => uploadFile(file, 'takeads-offers')),
      );
      const urls = uploaded
        .map((result) => result.secure_url)
        .filter((url): url is string => Boolean(url));
      addImages(urls);
      toast.success(
        urls.length === 1
          ? 'Image uploaded'
          : `${urls.length} images uploaded`,
      );
    } catch (error) {
      console.error('Offer image upload failed:', error);
      toast.error(
        error instanceof Error ? error.message : 'Failed to upload images.',
      );
    } finally {
      setIsUploading(false);
    }
  };

  const addUrl = () => {
    const url = urlDraft.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      toast.error('Enter a valid http(s) image URL.');
      return;
    }
    addImages([url]);
    setUrlDraft('');
  };

  const removeAt = (index: number) => {
    onChange(images.filter((_, current) => current !== index));
  };

  return (
    <div className="space-y-3">
      {images.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((url, index) => (
            <div
              key={`${url}-${index}`}
              className="group relative aspect-video overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={`Offer image ${index + 1}`}
                className="h-full w-full object-cover"
              />
              {index === 0 && (
                <span className="absolute left-2 top-2 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                  Primary
                </span>
              )}
              <button
                type="button"
                onClick={() => removeAt(index)}
                disabled={disabled}
                aria-label={`Remove image ${index + 1}`}
                className="absolute right-1.5 top-1.5 rounded-full bg-red-600/90 p-1 text-white opacity-100 transition-opacity hover:bg-red-700 focus-visible:opacity-100 disabled:hidden sm:opacity-0 sm:group-hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex h-24 items-center justify-center rounded-lg border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400">
          <div className="flex flex-col items-center gap-1 text-xs">
            <ImagePlus className="h-6 w-6" />
            No images yet
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || isUploading}
        >
          {isUploading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Upload className="mr-2 h-4 w-4" />
          )}
          {isUploading ? 'Uploading…' : 'Upload images'}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleUpload}
          disabled={disabled || isUploading}
        />
        <div className="flex min-w-[240px] flex-1 gap-2">
          <Input
            value={urlDraft}
            onChange={(event) => setUrlDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addUrl();
              }
            }}
            placeholder="Or paste an image URL"
            disabled={disabled}
          />
          <Button
            type="button"
            variant="secondary"
            onClick={addUrl}
            disabled={disabled || !urlDraft.trim()}
          >
            Add
          </Button>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        The first image is the primary thumbnail. Use only images MCOM is
        authorised to display, and record the source below. Uploads: JPG, PNG
        or WEBP, up to 5MB each.
      </p>
    </div>
  );
}
