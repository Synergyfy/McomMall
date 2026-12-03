'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import ImageCropDialog from '@/components/media/ImageCropDialog';

interface MediaCropperProps {
  isOpen: boolean;
  onClose: () => void;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  onCropSave: (croppedFile: File) => void;
  /** Optional: keep the original instead of cropping. */
  onUseOriginal?: () => void;
  aspect?: number;
}

/**
 * Backwards-compatible wrapper around ImageCropDialog. Existing screens use
 * this component to re-crop an already-uploaded image (e.g. a product image
 * that is shown from its remote URL).
 */
const MediaCropper: React.FC<MediaCropperProps> = ({
  isOpen,
  onClose,
  mediaUrl,
  mediaType,
  onCropSave,
  onUseOriginal,
  aspect,
}) => {
  if (mediaType !== 'image') {
    return (
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Video cropping isn&apos;t available</DialogTitle>
            <DialogDescription>
              Crop the video before uploading it, or keep the original video.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <ImageCropDialog
      open={isOpen}
      src={mediaUrl || null}
      fileName={mediaUrl?.split('/').pop()?.split('?')[0]}
      aspect={aspect}
      showAspectOptions={aspect === undefined}
      title="Crop image"
      description="Pinch or scroll to zoom, then drag to position the crop."
      onClose={onClose}
      onUseOriginal={onUseOriginal}
      onCrop={(file) => {
        onCropSave(file);
        onClose();
      }}
    />
  );
};

export default MediaCropper;
