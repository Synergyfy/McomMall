'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import ImageCropDialog, {
  type ImageCropAspectOption,
} from './ImageCropDialog';

export interface CropImageOptions {
  /** Initial aspect ratio. Omit to start at the image's natural ratio. */
  aspect?: number;
  /** Show the ratio presets. Defaults to true. */
  showAspectOptions?: boolean;
  aspectOptions?: ImageCropAspectOption[];
  cropShape?: 'rect' | 'round';
  title?: string;
  description?: string;
  /** Largest output side in pixels. Defaults to 2400. */
  maxDimension?: number;
  quality?: number;
  /** Show the "Keep original" action. Defaults to true. */
  allowOriginal?: boolean;
}

export type CropImageResult = File | null;

interface ImageCropContextValue {
  /**
   * Open the crop dialog and resolve with:
   *  - the cropped File when the user crops,
   *  - the original File when they choose "Keep original",
   *  - null when they cancel.
   *
   * Non-images (and animated GIFs, which cannot be cropped without losing the
   * animation) resolve immediately with the original file.
   */
  cropImage: (file: File, options?: CropImageOptions) => Promise<CropImageResult>;
}

interface CropRequest {
  file: File;
  options: CropImageOptions;
  resolve: (file: CropImageResult) => void;
  url: string;
}

const fallbackContext: ImageCropContextValue = {
  cropImage: (file) => Promise.resolve(file),
};

const ImageCropContext =
  createContext<ImageCropContextValue>(fallbackContext);

export function useImageCrop() {
  return useContext(ImageCropContext);
}

export function ImageCropProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [clientReady, setClientReady] = useState(false);
  const [request, setRequest] = useState<CropRequest | null>(null);
  const activeRequest = useRef<CropRequest | null>(null);

  useEffect(() => {
    setClientReady(true);
    return () => {
      if (activeRequest.current) {
        URL.revokeObjectURL(activeRequest.current.url);
        activeRequest.current.resolve(null);
        activeRequest.current = null;
      }
    };
  }, []);

  const settle = useCallback(
    (result: CropImageResult) => {
      const current = activeRequest.current;
      if (!current) return;
      activeRequest.current = null;
      setRequest(null);
      URL.revokeObjectURL(current.url);
      current.resolve(result);
    },
    [],
  );

  const cropImage = useCallback(
    (file: File, options: CropImageOptions = {}) => {
      if (!file.type.startsWith('image/') || file.type === 'image/gif') {
        return Promise.resolve(file);
      }

      return new Promise<CropImageResult>((resolve) => {
        // If a previous call is still open (e.g. rapid multi-select), settle it
        // as cancelled before replacing it.
        if (activeRequest.current) {
          URL.revokeObjectURL(activeRequest.current.url);
          activeRequest.current.resolve(null);
        }

        const next: CropRequest = {
          file,
          options,
          resolve,
          url: URL.createObjectURL(file),
        };
        activeRequest.current = next;
        setRequest(next);
      });
    },
    [],
  );

  const value = useMemo(() => ({ cropImage }), [cropImage]);

  return (
    <ImageCropContext.Provider value={value}>
      {children}
      {clientReady && request && (
        <ImageCropDialog
          open
          src={request.url}
          fileName={request.file.name}
          mimeType={request.file.type}
          aspect={request.options.aspect}
          showAspectOptions={request.options.showAspectOptions}
          aspectOptions={request.options.aspectOptions}
          cropShape={request.options.cropShape}
          title={request.options.title}
          description={request.options.description}
          maxDimension={request.options.maxDimension}
          quality={request.options.quality}
          onClose={() => settle(null)}
          onUseOriginal={
            request.options.allowOriginal === false
              ? undefined
              : () => settle(request.file)
          }
          onCrop={(file) => settle(file)}
        />
      )}
    </ImageCropContext.Provider>
  );
}

export default ImageCropProvider;
