'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ReviewForm } from './ReviewForm';

interface AddReviewModalProps {
  businessId?: string;
  productId?: string;
  serviceId?: string;
  disabled?: boolean;
  disabledMessage?: string;
}

export function AddReviewModal({
  businessId,
  productId,
  serviceId,
  disabled,
  disabledMessage,
}: AddReviewModalProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (disabled) {
    return (
      <div className="flex flex-col items-end gap-1">
        <Button
          variant="outline"
          disabled
          className="border-primary text-primary opacity-60 cursor-not-allowed"
        >
          Write a Review
        </Button>
        {disabledMessage && (
          <p className="text-xs text-gray-500 text-right max-w-[240px]">
            {disabledMessage}
          </p>
        )}
      </div>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="border-primary text-primary hover:bg-primary/5">Write a Review</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Write a Review</DialogTitle>
        </DialogHeader>
        <ReviewForm 
            businessId={businessId} 
            productId={productId} 
            serviceId={serviceId} 
            onSuccess={() => setIsOpen(false)} 
        />
      </DialogContent>
    </Dialog>
  );
}
