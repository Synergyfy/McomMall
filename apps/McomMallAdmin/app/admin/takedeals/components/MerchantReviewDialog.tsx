'use client';

import { Check, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export type MerchantReviewDecision = 'accepted' | 'rejected';

interface MerchantReviewDialogProps {
  decision: MerchantReviewDecision | null;
  merchantName: string;
  isPending?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const decisionStyles: Record<
  MerchantReviewDecision,
  {
    icon: typeof Check;
    iconWrap: string;
    panel: string;
    button: string;
  }
> = {
  accepted: {
    icon: Check,
    iconWrap: 'bg-emerald-100 text-emerald-700 ring-4 ring-emerald-50',
    panel: 'border-emerald-100 bg-gradient-to-r from-emerald-50 to-white',
    button: 'bg-emerald-600 text-white hover:bg-emerald-700',
  },
  rejected: {
    icon: X,
    iconWrap: 'bg-rose-100 text-rose-700 ring-4 ring-rose-50',
    panel: 'border-rose-100 bg-gradient-to-r from-rose-50 to-white',
    button: 'bg-rose-600 text-white hover:bg-rose-700',
  },
};

const decisionCopy: Record<
  MerchantReviewDecision,
  { title: string; confirm: string; description: string }
> = {
  accepted: {
    title: 'Accept this merchant?',
    confirm: 'Accept merchant',
    description:
      'This marks the merchant as accepted in MCOM Mall so offers can be created from it. It does not publish anything — each offer still needs its own approval and publication. The selected classification and review note are saved with this decision.',
  },
  rejected: {
    title: 'Reject this merchant?',
    confirm: 'Reject merchant',
    description:
      'This marks the merchant as rejected in MCOM Mall and blocks new offers from it. The TakeDeals data stays stored and the merchant can be accepted later if needed. The selected classification and review note are saved with this decision.',
  },
};

export function MerchantReviewDialog({
  decision,
  merchantName,
  isPending = false,
  onCancel,
  onConfirm,
}: MerchantReviewDialogProps) {
  const style = decision ? decisionStyles[decision] : null;
  const copy = decision ? decisionCopy[decision] : null;
  const Icon = style?.icon;

  return (
    <Dialog
      open={!!decision}
      onOpenChange={(open) => {
        if (!open && !isPending) onCancel();
      }}
    >
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <div
          className={cn(
            'flex items-start gap-3 border-b px-6 py-5 pr-12',
            style?.panel,
          )}
        >
          {Icon && (
            <div
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                style?.iconWrap,
              )}
            >
              <Icon className="h-5 w-5" />
            </div>
          )}
          <DialogHeader className="flex-1 gap-1.5">
            <DialogTitle className="text-base">{copy?.title}</DialogTitle>
            <DialogDescription>
              {merchantName && (
                <span className="font-medium text-slate-800">
                  {merchantName}
                </span>
              )}
              {merchantName && <br />}
              {copy?.description}
            </DialogDescription>
          </DialogHeader>
        </div>
        <DialogFooter className="px-6 py-4">
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            Cancel
          </Button>
          <Button
            onClick={onConfirm}
            disabled={isPending}
            className={cn(style?.button)}
          >
            {isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              Icon && <Icon className="mr-2 h-4 w-4" />
            )}
            {copy?.confirm ?? 'Continue'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
