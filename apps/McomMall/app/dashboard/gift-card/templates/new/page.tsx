'use client';

import { RequireCapability } from '@/components/capability/RequireCapability';
import { GiftCardTemplateForm } from '../components/GiftCardTemplateForm';

export default function NewGiftCardTemplatePage() {
  return (
    <RequireCapability resource="giftCards" checkLimit>
      <GiftCardTemplateForm />
    </RequireCapability>
  );
}
