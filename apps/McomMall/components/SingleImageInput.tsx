'use client';

import React, { useRef, useState, ChangeEvent } from 'react';
import { motion } from 'framer-motion';
import { LucideImage } from 'lucide-react';
import clsx from 'clsx';
import { useImageCrop } from '@/components/media/ImageCropProvider';

interface SingleImageInputProps {
  onImageChange?: (image: File | null) => void;
  className?: string;
  /** Initial preview (e.g. an existing remote URL). */
  value?: string | null;
  /** Maximum size of the original file, in MB. Defaults to 5. */
  maxSizeMb?: number;
  aspect?: number;
}

const SingleImageInput: React.FC<SingleImageInputProps> = ({
  onImageChange,
  className,
  value,
  maxSizeMb = 5,
  aspect,
}) => {
  const { cropImage } = useImageCrop();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(value ?? null);
  const [error, setError] = useState<string | null>(null);

  const handleImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) {
      setPreview(null);
      onImageChange?.(null);
      return;
    }

    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }

    if (file.size > maxSizeMb * 1024 * 1024) {
      setError(`Image size must not exceed ${maxSizeMb}MB.`);
      return;
    }

    const originalUrl = URL.createObjectURL(file);
    const prepared = await cropImage(file, {
      aspect,
      showAspectOptions: true,
      title: 'Crop image',
      description: 'Choose a ratio or keep the full image.',
      maxDimension: 2000,
    });

    if (!prepared) {
      URL.revokeObjectURL(originalUrl);
      return;
    }

    setError(null);
    setPreview(URL.createObjectURL(prepared));
    onImageChange?.(prepared);
  };

  const handleClick = () => {
    inputRef.current?.click();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className={clsx(
        'w-full h-full border-2 border-gray-300 rounded-lg flex items-center justify-center bg-gray-100 cursor-pointer overflow-hidden',
        className,
      )}
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') handleClick();
      }}
    >
      {preview ? (
        <img
          src={preview}
          alt="Selected"
          width={256}
          height={256}
          className="object-cover rounded-lg w-full h-full"
        />
      ) : (
        <div className="flex flex-col items-center text-gray-400">
          <LucideImage size={24} />
          <p className="text-xs mt-1">Tap to upload image (max {maxSizeMb}MB)</p>
        </div>
      )}
      {error && <p className="text-xs text-red-600 px-2">{error}</p>}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageChange}
      />
    </motion.div>
  );
};

export default SingleImageInput;
