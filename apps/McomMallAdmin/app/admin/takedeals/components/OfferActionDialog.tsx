'use client';

import { Check, Link2, Loader2, Pause, Rocket, Save, X } from 'lucide-react';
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

export type OfferActionKind =
  | 'save'
  | 'approve'
  | 'publish'
  | 'pause'
  | 'reject'
  | 'resolve';

interface OfferActionDialogProps {
  action: OfferActionKind | null;
  offerTitle: string;
  isPending?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const actionStyles: Record<
  OfferActionKind,
  {
    icon: typeof Check;
    iconWrap: string;
    panel: string;
    button: string;
  }
> = {
  save: {
    icon: Save,
    iconWrap: 'bg-indigo-100 text-indigo-700 ring-4 ring-indigo-50',
    panel: 'border-indigo-100 bg-gradient-to-r from-indigo-50 to-white',
    button: 'bg-indigo-600 text-white hover:bg-indigo-700',
  },
  approve: {
    icon: Check,
    iconWrap: 'bg-emerald-100 text-emerald-700 ring-4 ring-emerald-50',
    panel: 'border-emerald-100 bg-gradient-to-r from-emerald-50 to-white',
    button: 'bg-emerald-600 text-white hover:bg-emerald-700',
  },
  publish: {
    icon: Rocket,
    iconWrap: 'bg-sky-100 text-sky-700 ring-4 ring-sky-50',
    panel: 'border-sky-100 bg-gradient-to-r from-sky-50 to-white',
    button: 'bg-sky-600 text-white hover:bg-sky-700',
  },
  pause: {
    icon: Pause,
    iconWrap: 'bg-amber-100 text-amber-700 ring-4 ring-amber-50',
    panel: 'border-amber-100 bg-gradient-to-r from-amber-50 to-white',
    button: 'bg-amber-600 text-white hover:bg-amber-700',
  },
  reject: {
    icon: X,
    iconWrap: 'bg-rose-100 text-rose-700 ring-4 ring-rose-50',
    panel: 'border-rose-100 bg-gradient-to-r from-rose-50 to-white',
    button: 'bg-rose-600 text-white hover:bg-rose-700',
  },
  resolve: {
    icon: Link2,
    iconWrap: 'bg-teal-100 text-teal-700 ring-4 ring-teal-50',
    panel: 'border-teal-100 bg-gradient-to-r from-teal-50 to-white',
    button: 'bg-teal-600 text-white hover:bg-teal-700',
  },
};

const actionCopy: Record<
  OfferActionKind,
  { title: string; confirm: string; description: string }
> = {
  save: {
    title: 'Save changes?',
    confirm: 'Save changes',
    description:
      "This updates the offer's presentation and audience. It does not publish the offer or change its approval status.",
  },
  approve: {
    title: 'Approve offer?',
    confirm: 'Approve offer',
    description:
      'This moves the offer from pending to approved. It still will not appear in the storefront until you publish it. Approving requires a resolved tracking link.',
  },
  publish: {
    title: 'Publish offer?',
    confirm: 'Publish offer',
    description:
      'This makes the offer live in the storefront for its current audience. Public offers are visible to all shoppers; plan-only offers are visible only in the business dashboard. You can pause it at any time.',
  },
  pause: {
    title: 'Pause offer?',
    confirm: 'Pause offer',
    description:
      'This hides the offer from the storefront immediately. Its approval, tracking link and settings are kept, so you can publish it again later.',
  },
  reject: {
    title: 'Reject offer?',
    confirm: 'Reject offer',
    description:
      'This marks the offer as rejected and removes it from the storefront. Its settings are kept, so it can be approved again later.',
  },
  resolve: {
    title: 'Resolve tracking link?',
    confirm: 'Resolve link',
    description:
      'This asks TakeDeals to turn the destination into an affiliate tracking link and stores the subId used for click reports. An existing valid link is kept.',
  },
};

export function OfferActionDialog({
  action,
  offerTitle,
  isPending = false,
  onCancel,
  onConfirm,
}: OfferActionDialogProps) {
  const style = action ? actionStyles[action] : null;
  const copy = action ? actionCopy[action] : null;
  const Icon = style?.icon;

  return (
    <Dialog
      open={!!action}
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
              {offerTitle && (
                <span className="font-medium text-slate-800">{offerTitle}</span>
              )}
              {offerTitle && <br />}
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
