'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import api from '@/service/api';
import {
  clearPendingPayPalPurchase,
  readPendingPayPalPurchase,
} from '@/lib/paypal-return';

type Status = 'loading' | 'success' | 'error' | 'cancelled';

function ReturnContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status>('loading');
  const [message, setMessage] = useState('Finishing your payment…');
  const token = searchParams.get('token');
  const cancelled = searchParams.get('cancel') === '1';

  useEffect(() => {
    if (cancelled) {
      clearPendingPayPalPurchase();
      setStatus('cancelled');
      setMessage('PayPal checkout was cancelled.');
      return;
    }
    if (!token) {
      setStatus('error');
      setMessage('PayPal did not return an order reference.');
      return;
    }
    const pending = readPendingPayPalPurchase();
    if (!pending) {
      setStatus('error');
      setMessage(
        'We could not find the purchase this PayPal payment belongs to.',
      );
      return;
    }

    let body: Record<string, unknown>;
    let endpoint = '/payments/record';
    if (pending.purpose === 'checkout') {
      const d = pending.details;
      endpoint = '/order/checkout';
      body = {
        payment: {
          paymentMethod: 'paypal',
          amount: d.amount,
          transactionId: token,
          idempotencyKey: d.idempotencyKey,
        },
        couponCode: d.couponCode,
        offerId: d.offerId,
        ...(d.fromCart
          ? {}
          : {
              directPurchase: {
                productId: d.productId,
                quantity: d.quantity,
              },
            }),
      };
    } else {
      const d = pending.details;
      body = {
        amount: d.amount,
        isTrial: false,
        paymentGateway: 'PAYPAL',
        transactionId: token,
        currency: 'gbp',
        purpose: 'MEMBERSHIP',
        planVariantId: d.planVariantId,
      };
    }

    let active = true;
    api
      .post(endpoint, body)
      .then(() => {
        if (!active) return;
        clearPendingPayPalPurchase();
        setStatus('success');
        setMessage('Payment received and your purchase is complete.');
      })
      .catch((error: any) => {
        if (!active) return;
        setStatus('error');
        setMessage(
          error?.response?.data?.message ||
            error?.message ||
            'We could not complete the payment.',
        );
      });
    return () => {
      active = false;
    };
  }, [token, cancelled]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-6 py-16">
      <div className="w-full max-w-md rounded-3xl border border-gray-100 bg-white p-10 text-center shadow-sm">
        <h1 className="text-2xl font-black text-gray-900">
          {status === 'loading'
            ? 'Confirming PayPal payment'
            : status === 'success'
              ? 'Payment successful'
              : status === 'cancelled'
                ? 'PayPal checkout cancelled'
                : 'Payment could not be completed'}
        </h1>
        <p className="mt-3 text-sm text-gray-500">{message}</p>
        <Link
          href={status === 'success' ? '/dashboard/store/orders' : '/pricing'}
          className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-orange-600 px-5 py-3 font-bold text-white hover:bg-orange-700"
        >
          Continue
        </Link>
      </div>
    </main>
  );
}

export default function AdminPayPalReturnPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center">Loading…</div>}>
      <ReturnContent />
    </Suspense>
  );
}
