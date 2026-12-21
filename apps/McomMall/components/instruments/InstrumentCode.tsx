'use client';

import React, { useState } from 'react';
import { Check, Copy, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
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
import {
  useRequestGiftCardCodeReveal,
  useVerifyGiftCardCodeReveal,
} from '@/service/gift-card/hook';
import {
  useRequestVoucherCodeReveal,
  useVerifyVoucherCodeReveal,
} from '@/service/hooks/useVoucherService';

interface InstrumentCodeProps {
  kind: 'gift-card' | 'voucher';
  id: string;
  maskedCode: string;
  hasBalance?: boolean;
  onRevealedChange?: (code: string | null) => void;
  codeClassName?: string;
  buttonClassName?: string;
  copyButtonClassName?: string;
}

function extractErrorMessage(error: any, fallback: string): string {
  const message =
    error?.response?.data?.message || error?.message || fallback;
  return Array.isArray(message) ? message.join(', ') : String(message);
}

/**
 * Displays a masked gift card / voucher code with an eye button.
 *
 * The full code is never present in the page response: clicking the eye asks
 * the backend to reveal it. When the instrument has a balance and the user's
 * recent verification window has expired, the backend emails a 6-digit OTP
 * which is verified in the dialog below.
 */
export default function InstrumentCode({
  kind,
  id,
  maskedCode,
  hasBalance,
  onRevealedChange,
  codeClassName = 'font-mono text-xs font-bold tracking-wider',
  buttonClassName = 'text-slate-500 hover:text-slate-900',
  copyButtonClassName = 'text-slate-500 hover:text-slate-900',
}: InstrumentCodeProps) {
  const [revealedCode, setRevealedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [otpOpen, setOtpOpen] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [emailHint, setEmailHint] = useState<string>('');

  const requestGiftCard = useRequestGiftCardCodeReveal();
  const verifyGiftCard = useVerifyGiftCardCodeReveal();
  const requestVoucher = useRequestVoucherCodeReveal();
  const verifyVoucher = useVerifyVoucherCodeReveal();

  const isRequesting =
    requestGiftCard.isPending || requestVoucher.isPending;
  const isVerifying = verifyGiftCard.isPending || verifyVoucher.isPending;

  const requestReveal = async (options?: { silent?: boolean }) => {
    try {
      const result =
        kind === 'gift-card'
          ? await requestGiftCard.mutateAsync(id)
          : await requestVoucher.mutateAsync(id);

      if (result?.revealed && result.code) {
        setRevealedCode(result.code);
        onRevealedChange?.(result.code);
        setOtpOpen(false);
        return;
      }

      setEmailHint(result?.emailHint || 'your email address');
      setOtp('');
      setOtpError(null);
      setOtpOpen(true);
      if (!options?.silent) {
        toast.info(
          result?.message ||
            'We sent a 6-digit verification code to your email.',
        );
      }
    } catch (error: any) {
      toast.error(extractErrorMessage(error, 'Could not reveal this code.'));
    }
  };

  const verifyOtp = async () => {
    if (otp.length !== 6) {
      setOtpError('Enter the 6-digit code sent to your email.');
      return;
    }
    setOtpError(null);
    try {
      const result =
        kind === 'gift-card'
          ? await verifyGiftCard.mutateAsync({ id, otp })
          : await verifyVoucher.mutateAsync({ id, otp });

      if (result?.code) {
        setRevealedCode(result.code);
        onRevealedChange?.(result.code);
        setOtpOpen(false);
        setOtp('');
        toast.success('Code revealed.');
      }
    } catch (error: any) {
      const message = extractErrorMessage(
        error,
        'Invalid verification code.',
      );
      setOtpError(message);
    }
  };

  const handleHide = () => {
    setRevealedCode(null);
    setCopied(false);
    onRevealedChange?.(null);
  };

  const handleCopy = async () => {
    if (!revealedCode) return;
    try {
      await navigator.clipboard.writeText(revealedCode);
      setCopied(true);
      toast.success('Code copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy the code.');
    }
  };

  return (
    <span
      className="inline-flex items-center gap-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      <span className={codeClassName}>{revealedCode || maskedCode}</span>

      {revealedCode ? (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void handleCopy();
            }}
            className={copyButtonClassName}
            aria-label="Copy code"
            title="Copy code"
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleHide();
            }}
            className={buttonClassName}
            aria-label="Hide code"
            title="Hide code"
          >
            <EyeOff size={14} />
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void requestReveal();
          }}
          disabled={isRequesting}
          className={buttonClassName}
          aria-label="Reveal code"
          title={
            hasBalance === false
              ? 'Reveal code (no verification needed for zero balance)'
              : 'Reveal code'
          }
        >
          {isRequesting ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Eye size={14} />
          )}
        </button>
      )}

      <Dialog open={otpOpen} onOpenChange={setOtpOpen}>
        <DialogContent
          className="sm:max-w-md"
          onClick={(e) => e.stopPropagation()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-orange-600" />
              Verify to reveal code
            </DialogTitle>
            <DialogDescription>
              We sent a 6-digit verification code to{' '}
              <strong className="text-slate-800">{emailHint}</strong>. Enter it
              below to reveal this {kind === 'gift-card' ? 'gift card' : 'voucher'}{' '}
              code.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <OTPInput length={6} value={otp} onChange={setOtp} />
            {otpError && (
              <p className="text-center text-xs font-medium text-red-600">
                {otpError}
              </p>
            )}
            <p className="text-center text-[11px] text-slate-500">
              Once verified, you won&apos;t need another code for a short while.
            </p>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              onClick={() => requestReveal()}
              disabled={isRequesting || isVerifying}
            >
              {isRequesting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Resend code
            </Button>
            <Button
              type="button"
              onClick={verifyOtp}
              disabled={isVerifying || otp.length !== 6}
              className="bg-orange-600 hover:bg-orange-700"
            >
              {isVerifying ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Verify &amp; reveal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </span>
  );
}
