'use client';

import { useRouter } from 'next/navigation';
import PromotionalOfferForm from '@/app/admin/affiliate-offers/components/PromotionalOfferForm';
import { useCreatePromotionalOffer } from '@/service/affiliate-offers/hook';

export default function NewPromotionalProductPage() {
  const router = useRouter();
  const createOffer = useCreatePromotionalOffer();

  return (
    <PromotionalOfferForm
      offeringType="product"
      isSaving={createOffer.isPending}
      onSubmit={(payload) =>
        createOffer.mutate(payload, {
          onSuccess: () => router.push('/admin/affiliate-offers'),
        })
      }
    />
  );
}
