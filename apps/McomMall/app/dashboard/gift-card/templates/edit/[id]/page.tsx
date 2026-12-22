'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useGetGiftCardTemplateById } from '@/service/gift-card/hook';
import { GiftCardTemplateForm } from '../../components/GiftCardTemplateForm';

export default function EditGiftCardTemplatePage() {
  const params = useParams();
  const id = params.id as string;
  const { data: template, isPending, isError } = useGetGiftCardTemplateById(id);

  if (isPending) {
    return (
      <div className="flex min-h-full items-center justify-center bg-[#fff8f5] p-6">
        <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
      </div>
    );
  }

  if (isError || !template) {
    return (
      <div className="min-h-full bg-[#fff8f5] p-4 sm:p-6">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <Link
            href="/dashboard/gift-card/templates"
            className="rounded-full border border-gray-200 bg-white p-2 text-gray-500 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <p className="text-sm text-gray-600">
            Gift card template could not be loaded.
          </p>
        </div>
      </div>
    );
  }

  return <GiftCardTemplateForm key={template.id} template={template} />;
}
