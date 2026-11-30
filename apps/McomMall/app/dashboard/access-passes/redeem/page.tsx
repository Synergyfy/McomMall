'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  PartyPopper,
  Ticket,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  useGetMyAccessPass,
  useRedeemAccessPassCode,
} from '@/service/access-passes/hooks';
import {
  RedeemCodeResult,
  formatAccessPassDate,
} from '@/service/access-passes/types';
import { getAccessPassErrorMessage } from '@/service/access-passes/api';

const ACCESS_PASS_TOAST = { position: 'top-center' as const };

export default function RedeemAccessPassPage() {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RedeemCodeResult | null>(null);
  const redeem = useRedeemAccessPassCode();
  const { refetch } = useGetMyAccessPass();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const prefill = params.get('code');
    if (prefill) setCode(prefill.toUpperCase());
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    if (!value) {
      setError('Enter the code from your email or message.');
      return;
    }
    setError(null);
    try {
      const response = await redeem.mutateAsync(value);
      setResult(response);
      toast.success(
        'Code redeemed. Your access pass is active.',
        ACCESS_PASS_TOAST,
      );
      refetch();
    } catch (err) {
      setError(getAccessPassErrorMessage(err));
    }
  };

  if (result) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 pb-24 pt-8 sm:px-6 md:pb-12">
        <div className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-sm">
          <div className="bg-gradient-to-br from-emerald-500 to-teal-500 p-6 text-white">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
              <PartyPopper className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-2xl font-black tracking-tight">
              Pass activated
            </h1>
            <p className="mt-1 text-sm text-white/90">
              {result.pass.planName} is now on your account.
            </p>
          </div>
          <div className="space-y-4 p-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  Days remaining
                </p>
                <p className="text-2xl font-black text-gray-900">
                  {result.pass.daysRemaining}
                </p>
              </div>
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  Expires
                </p>
                <p className="text-sm font-bold text-gray-900">
                  {formatAccessPassDate(result.pass.expiresAt)}
                </p>
              </div>
            </div>

            {result.extended ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                You already had this pass, so we extended it instead of replacing
                it. Your previous access was not shortened.
              </p>
            ) : null}

            {result.pass.features?.length ? (
              <ul className="space-y-2">
                {result.pass.features.slice(0, 6).map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2 text-sm text-gray-700"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    {feature}
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="flex flex-col gap-2 pt-2 sm:flex-row">
              <Button
                asChild
                className="h-11 w-full bg-orange-700 text-white hover:bg-orange-800"
              >
                <Link href="/dashboard/access-passes">
                  View my pass
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setResult(null);
                  setCode('');
                }}
                className="h-11 w-full"
              >
                Redeem another code
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 pb-24 pt-8 sm:px-6 md:pb-12">
      <Link
        href="/dashboard/access-passes"
        className="inline-flex items-center gap-1 text-sm font-semibold text-gray-500 hover:text-gray-800"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to access passes
      </Link>

      <div className="mt-4 overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b bg-gradient-to-br from-orange-50 via-white to-amber-50 p-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight text-gray-900">
            Redeem an access pass
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Enter the code exactly as it appears in your email. Codes look like{' '}
            <span className="font-mono font-semibold text-gray-800">
              MCOM-XXXX-XXXX
            </span>
            .
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label
              htmlFor="access-pass-code"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-500"
            >
              Access pass code
            </label>
            <div className="relative">
              <Ticket className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" />
              <Input
                id="access-pass-code"
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.toUpperCase().replace(/\s+/g, ''))
                }
                placeholder="MCOM-XXXX-XXXX"
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                inputMode="text"
                className="h-12 pl-10 font-mono text-base tracking-[0.18em]"
              />
            </div>
          </div>

          {error ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={redeem.isPending}
            className="h-12 w-full bg-orange-700 text-base font-bold text-white hover:bg-orange-800"
          >
            {redeem.isPending ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Redeeming…
              </>
            ) : (
              <>
                <KeyRound className="h-5 w-5" />
                Redeem code
              </>
            )}
          </Button>

          <p className="text-center text-xs leading-relaxed text-gray-500">
            Not sure where your code is? Check the email or message you received
            when the pass was sent to you.
          </p>
        </form>
      </div>
    </div>
  );
}
