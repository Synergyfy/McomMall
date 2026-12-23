import { Suspense } from 'react';
import CheckoutClient from './components/CheckoutClient';
import CheckoutAuthGate from './components/CheckoutAuthGate';

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div>Loading checkout...</div>}>
      <CheckoutAuthGate>
        <CheckoutClient />
      </CheckoutAuthGate>
    </Suspense>
  );
}
