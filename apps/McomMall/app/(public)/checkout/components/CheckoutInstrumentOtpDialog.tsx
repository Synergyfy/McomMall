'use client';

import { Loader2, ShieldCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import OTPInput from '@/components/ui/otp-input';

interface CheckoutInstrumentOtpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrumentLabel: string;
  emailHint: string;
  message?: string;
  otp: string;
  onOtpChange: (value: string) => void;
  error?: string | null;
  isVerifying: boolean;
  isSending: boolean;
  onVerify: () => void;
  onResend: () => void;
}

export default function CheckoutInstrumentOtpDialog({
  open,
  onOpenChange,
  instrumentLabel,
  emailHint,
  message,
  otp,
  onOtpChange,
  error,
  isVerifying,
  isSending,
  onVerify,
  onResend,
}: CheckoutInstrumentOtpDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-orange-600" />
            Verify with the {instrumentLabel} owner
          </DialogTitle>
          <DialogDescription>
            {message ||
              `This ${instrumentLabel} does not belong to your account. We sent a 6-digit verification code to its owner${
                emailHint ? ` (${emailHint})` : ''
              }. Enter the code they share with you to check the balance and use it.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <OTPInput length={6} value={otp} onChange={onOtpChange} />
          {error && (
            <p className="text-center text-xs font-medium text-red-600">
              {error}
            </p>
          )}
          <p className="text-center text-[11px] text-slate-500">
            Only someone who can access {emailHint || 'the owner email'} can
            share this one-time code. Never share codes you did not request.
          </p>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={onResend}
            disabled={isSending || isVerifying}
          >
            {isSending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Resend code
          </Button>
          <Button
            type="button"
            onClick={onVerify}
            disabled={isVerifying || otp.length !== 6}
            className="bg-orange-600 hover:bg-orange-700"
          >
            {isVerifying ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Verify &amp; continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
