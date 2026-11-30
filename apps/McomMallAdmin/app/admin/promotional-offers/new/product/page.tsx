'use client';

import { useRouter } from 'next/navigation';
import PromotionOfferForm from '@/app/admin/promotional-offers/components/PromotionOfferForm';
import { useCreatePromotionOffer } from '@/service/promotional-offers/hook';

export default function NewPromotionalProductPage() {
  const router = useRouter();
  const createOffer = useCreatePromotionOffer();

  return (
    <PromotionOfferForm
      offeringType="product"
      isSaving={createOffer.isPending}
      onSubmit={(payload) =>
        createOffer.mutate(payload, {
          onSuccess: () => router.push('/admin/promotional-offers'),
        })
      }
    />
  );
}
