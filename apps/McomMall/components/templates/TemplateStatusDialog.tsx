'use client';

import React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Loader2 } from 'lucide-react';

type TemplateKind = 'gift card' | 'voucher' | 'coupon';

interface TemplateStatusDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templateKind: TemplateKind;
  templateName?: string;
  action: 'deactivate' | 'reactivate';
  isPending?: boolean;
  onProceed: () => void | Promise<void>;
}

export function TemplateStatusDialog({
  open,
  onOpenChange,
  templateKind,
  templateName,
  action,
  isPending = false,
  onProceed,
}: TemplateStatusDialogProps) {
  const isDeactivating = action === 'deactivate';

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="rounded-[2rem] border-none p-8 shadow-2xl sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-2xl font-black tracking-tight text-slate-900">
            {isDeactivating ? 'Deactivate' : 'Reactivate'} {templateKind}{' '}
            template?
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-4 pt-2 text-left text-sm text-slate-600">
              {templateName ? (
                <p className="font-bold text-slate-900">{templateName}</p>
              ) : null}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-black uppercase tracking-wide text-slate-800">
                  If you proceed
                </p>
                {isDeactivating ? (
                  <ul className="mt-2 list-disc space-y-1.5 pl-5">
                    <li>
                      This {templateKind} template will be hidden from the
                      marketplace and no new customers can buy it.
                    </li>
                    <li>
                      Customers who already bought this {templateKind} can
                      still use their existing balance as normal.
                    </li>
                    <li>
                      You can reactivate the template at any time to make it
                      available again.
                    </li>
                  </ul>
                ) : (
                  <ul className="mt-2 list-disc space-y-1.5 pl-5">
                    <li>
                      This {templateKind} template will appear in the
                      marketplace and be available for new purchases again.
                    </li>
                    <li>
                      Existing customers and {templateKind}s already issued
                      from this template are not affected.
                    </li>
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <p className="font-black uppercase tracking-wide text-slate-800">
                  If you cancel
                </p>
                <p className="mt-1.5">
                  Nothing will change. This template will stay{' '}
                  {isDeactivating
                    ? 'active and visible'
                    : 'inactive and hidden'}{' '}
                  in the marketplace.
                </p>
              </div>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-6 gap-3">
          <AlertDialogCancel
            disabled={isPending}
            className="h-11 rounded-xl border-slate-200 px-5 font-bold"
          >
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              void onProceed();
            }}
            className={`h-11 rounded-xl px-5 font-bold text-white ${
              isDeactivating
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing…
              </>
            ) : (
              'Proceed'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
