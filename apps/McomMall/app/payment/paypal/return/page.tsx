'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import api from '@/service/api';
import {
  clearPendingPayPalPurchase,
  PayPalPurchasePurpose,
  readPendingPayPalPurchase,
} from '@/lib/paypal-return';
import { getPaymentErrorInfo } from '@/lib/payment-errors';

type Status = 'loading' | 'success' | 'error' | 'cancelled';

interface ReturnRequest {
  endpoint: string;
  body: Record<string, unknown>;
}

function buildReturnRequest(
  purpose: PayPalPurchasePurpose,
  details: Record<string, any>,
  token: string,
): ReturnRequest {
  switch (purpose) {
    case 'gift-card':
      return {
        endpoint: '/gift-cards/purchase/verify',
        body: {
          paymentProvider: 'paypal',
          transactionId: token,
          purchaseDetails: {
            ...details,
            paymentProvider: 'paypal',
          },
        },
      };
    case 'voucher':
      return {
        endpoint: '/vouchers/verify-purchase',
        body: {
          paymentProvider: 'paypal',
          transactionId: token,
          purchaseDetails: {
            ...details,
            paymentProvider: 'paypal',
          },
        },
      };
    case 'coupon':
      return {
        endpoint: '/coupons/verify-purchase',
        body: {
          paymentProvider: 'paypal',
          transactionId: token,
          purchaseDetails: details,
        },
      };
    case 'booking':
      return {
        endpoint: '/bookings/verify-payment',
        body: {
          bookingId: details.bookingId,
          amount: details.amount,
          paymentProvider: 'paypal',
          transactionId: token,
        },
      };
    case 'gift-card-reload':
      return {
        endpoint: `/gift-cards/${encodeURIComponent(String(details.code))}/verify-reload`,
        body: {
          paymentProvider: 'paypal',
          transactionId: token,
          reloadDetails: { amount: details.amount },
        },
      };
    case 'voucher-reload':
      return {
        endpoint: `/vouchers/${encodeURIComponent(String(details.code))}/verify-reload`,
        body: {
          paymentProvider: 'paypal',
          transactionId: token,
          reloadDetails: { amount: details.amount },
        },
      };
    case 'coupon-reload':
      return {
        endpoint: `/coupons/${encodeURIComponent(String(details.code))}/verify-reload`,
        body: {
          amount: details.amount,
          paymentProvider: 'paypal',
          transactionId: token,
        },
      };
    case 'money-voucher':
      return {
        endpoint: '/money-engine/purchase',
        body: {
          rewardDefinitionId: details.rewardDefinitionId,
          paymentAmount: details.amount,
          transactionId: token,
          paymentGateway: 'PAYPAL',
        },
      };
    case 'money-contribution':
      return {
        endpoint: `/money-engine/vouchers/${encodeURIComponent(String(details.code))}/contribute`,
        body: {
          amount: details.amount,
          paymentGateway: 'PAYPAL',
          transactionId: token,
        },
      };
    case 'campaign':
      return {
        endpoint: `/campaign-cashback/${encodeURIComponent(String(details.campaignId))}/contribute`,
        body: {
          amount: details.amount,
          paymentMethod: 'paypal',
          transactionId: token,
        },
      };
    case 'payg':
      return {
        endpoint: '/payments/record',
        body: {
          amount: details.amount,
          planType: details.planType || 'PAYG',
          purpose: 'PAYG_TOPUP',
          paygOption: details.paygOption,
          isTrial: Boolean(details.isTrial),
          paymentGateway: 'PAYPAL',
          transactionId: token,
          currency: 'gbp',
        },
      };
    case 'wallet-topup':
      return {
        endpoint: '/wallet/fund/verify',
        body: {
          transactionId: token,
          amount: details.amount,
          paymentProvider: 'paypal',
        },
      };
    default:
      throw new Error('Unsupported PayPal purchase type.');
  }
}

function PayPalReturnContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status>('loading');
  const [message, setMessage] = useState('Finishing your purchase…');
  const [code, setCode] = useState<string | null>(null);
  const [purpose, setPurpose] = useState<PayPalPurchasePurpose | null>(null);
  const [returnTo, setReturnTo] = useState('/dashboard');
  const [isOrderReturn, setIsOrderReturn] = useState(false);
  const token = searchParams.get('token');
  const cancelled = searchParams.get('cancel') === '1';
  const requestedReturnTo = searchParams.get('returnTo');
  const orderPaymentIntentId = searchParams.get('paymentIntentId');
  const isOrderCheckout = searchParams.get('purpose') === 'order';

  useEffect(() => {
    if (requestedReturnTo?.startsWith('/')) {
      setReturnTo(requestedReturnTo);
    }

    if (cancelled) {
      clearPendingPayPalPurchase();
      setStatus('cancelled');
      setMessage('PayPal checkout was cancelled.');
      return;
    }

    if (isOrderCheckout && orderPaymentIntentId) {
      setIsOrderReturn(true);
      setReturnTo('/dashboard/orders');
      if (!token) {
        setStatus('error');
        setMessage(
          'PayPal did not return an order reference. If you were charged, please contact support.',
        );
        return;
      }

      let active = true;
      api
        .post(`/order/payment-intent/${orderPaymentIntentId}/complete`, {
          orderId: token,
        })
        .then((response) => {
          if (!active) return;
          setCode((response.data as { id?: string })?.id ?? null);
          setStatus('success');
          setMessage('Payment received and your order has been placed.');
        })
        .catch((error: unknown) => {
          if (!active) return;
          setStatus('error');
          setMessage(
            getPaymentErrorInfo(error).message ||
              'We could not finish your order. Please contact support if PayPal shows the payment as completed.',
          );
        });
      return () => {
        active = false;
      };
    }

    if (!token) {
      setStatus('error');
      setMessage(
        'PayPal did not return an order reference. If you were charged, please contact support.',
      );
      return;
    }

    const pending = readPendingPayPalPurchase();
    if (!pending) {
      setStatus('error');
      setMessage(
        'We could not find the purchase this PayPal payment belongs to. Please check your purchases before trying again.',
      );
      return;
    }

    let request: ReturnRequest;
    try {
      request = buildReturnRequest(
        pending.purpose,
        pending.purchaseDetails,
        token,
      );
    } catch {
      setStatus('error');
      setMessage('Unsupported PayPal purchase type.');
      return;
    }
    setPurpose(pending.purpose);

    let active = true;
    api
      .post(request.endpoint, request.body)
      .then((response) => {
        if (!active) return;
        const data = response.data as { code?: string };
        setCode(data?.code ?? null);
        clearPendingPayPalPurchase();
        setStatus('success');
        setMessage('Payment received and your purchase has been issued.');
      })
      .catch((error: unknown) => {
        if (!active) return;
        const statusCode = (error as { response?: { status?: number } })
          ?.response?.status;
        setStatus('error');
        setMessage(
          statusCode === 401
            ? 'Please sign in to finish this purchase, then refresh this page.'
            : getPaymentErrorInfo(error).message,
        );
      });

    return () => {
      active = false;
    };
  }, [
    token,
    cancelled,
    requestedReturnTo,
    isOrderCheckout,
    orderPaymentIntentId,
  ]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-6 py-16">
      <div className="w-full max-w-md rounded-3xl border border-gray-100 bg-white p-10 text-center shadow-sm">
        {status === 'loading' && (
          <>
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-orange-50">
              <Loader2 className="h-10 w-10 animate-spin text-orange-500" />
            </div>
            <h1 className="text-2xl font-black text-gray-900">
              Confirming PayPal payment
            </h1>
            <p className="mt-2 text-gray-500">{message}</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
              <CheckCircle2 className="h-10 w-10 text-green-600" />
            </div>
            <h1 className="text-2xl font-black text-gray-900">
              Payment successful
            </h1>
            <p className="mt-2 text-gray-500">{message}</p>
            {code && (
              <p className="mt-4 rounded-xl bg-gray-50 p-3 font-mono text-sm font-bold tracking-wider text-gray-900">
                {code}
              </p>
            )}
            <Link
              href={
                isOrderReturn ? '/dashboard/orders' : purchaseHistoryPath(purpose)
              }
              className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-orange-600 px-5 py-3 font-bold text-white hover:bg-orange-700"
            >
              {isOrderReturn ? 'View my orders' : 'View my purchase'}
            </Link>
            <Link
              href={returnTo}
              className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-gray-200 px-5 py-3 font-bold text-gray-700 hover:bg-gray-50"
            >
              {isOrderReturn ? 'Back to checkout' : 'Back to the listing'}
            </Link>
          </>
        )}

        {status === 'cancelled' && (
          <>
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-amber-100">
              <XCircle className="h-10 w-10 text-amber-600" />
            </div>
            <h1 className="text-2xl font-black text-gray-900">
              PayPal checkout cancelled
            </h1>
            <p className="mt-2 text-gray-500">{message}</p>
            <Link
              href={returnTo}
              className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-gray-900 px-5 py-3 font-bold text-white hover:bg-black"
            >
              Return to the listing
            </Link>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-red-50">
              <XCircle className="h-10 w-10 text-red-500" />
            </div>
            <h1 className="text-2xl font-black text-gray-900">
              We could not complete the purchase
            </h1>
            <p className="mt-2 text-gray-500">{message}</p>
            <p className="mt-3 text-xs text-gray-400">
              If PayPal shows the payment as completed, keep this page open and
              contact support with the PayPal receipt. Do not pay again.
            </p>
            <Link
              href={returnTo}
              className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-gray-900 px-5 py-3 font-bold text-white hover:bg-black"
            >
              Return to the listing
            </Link>
          </>
        )}
      </div>
    </main>
  );
}

function purchaseHistoryPath(purpose: PayPalPurchasePurpose | null) {
  if (purpose === 'gift-card' || purpose === 'gift-card-reload') {
    return '/dashboard/history/gift-card';
  }
  if (purpose === 'voucher' || purpose === 'voucher-reload') {
    return '/dashboard/history/my-vouchers';
  }
  if (purpose === 'coupon' || purpose === 'coupon-reload') {
    return '/dashboard/history/my-coupons';
  }
  if (purpose === 'booking') return '/dashboard/customer-bookings';
  if (purpose === 'money-voucher' || purpose === 'money-contribution') {
    return '/dashboard/coupons-vouchers';
  }
  if (purpose === 'campaign') return '/dashboard/cashback';
  if (purpose === 'payg') return '/pricing';
  return '/dashboard/wallet';
}

export default function PayPalReturnPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-gray-50">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </main>
      }
    >
      <PayPalReturnContent />
    </Suspense>
  );
}
