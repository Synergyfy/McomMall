"use client";
import React, { useState } from 'react';
import { Button } from "@/components/ui/button";
import { PlusCircle, Loader2, Zap, Terminal } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useGetGiftCardTemplates, useSetGiftCardTemplateActive } from '@/service/gift-card/hook';
import { GiftCardTemplate } from '@/service/gift-card/types';
import { useCapability } from '@/components/capability/CapabilityProvider';
import { UsageMeter } from '@/components/capability/UsageMeter';
import { CapabilityLockedNotice } from '@/components/capability/CapabilityLockedNotice';
import { QuotaLockedBadge } from '@/components/capability/QuotaLockedBadge';
import { TemplateStatusDialog } from '@/components/templates/TemplateStatusDialog';

const DashboardGiftCard = dynamic(() => import('@/app/dashboard/component/DashboardMarketingCards').then(mod => mod.DashboardGiftCard), {
  loading: () => <div className="aspect-[1.58/1] w-full bg-gray-100 animate-pulse rounded-[2rem]" />,
  ssr: false
});

const GiftCardTemplatesPage = () => {
  const router = useRouter();
  const capability = useCapability('giftCards');
  const { data: templates, isPending, isError } = useGetGiftCardTemplates();
  const setTemplateActive = useSetGiftCardTemplateActive();
  const [selectedTemplate, setSelectedTemplate] = useState<GiftCardTemplate | null>(null);

  const handleToggleActive = (id: string) => {
    const template = templates?.find((item) => item.id === id);
    if (template) setSelectedTemplate(template);
  };

  const handleConfirmToggle = async () => {
    if (!selectedTemplate) return;
    const nextActive = !selectedTemplate.isActive;
    try {
      await setTemplateActive.mutateAsync({
        id: selectedTemplate.id,
        isActive: nextActive,
      });
      toast.success(
        nextActive
          ? 'Gift card template reactivated and available in the marketplace again.'
          : 'Gift card template deactivated. Existing gift cards still work.',
      );
      setSelectedTemplate(null);
    } catch (error: any) {
      toast.error(
        error?.message ||
          `Failed to ${nextActive ? 'reactivate' : 'deactivate'} gift card template.`,
      );
    }
  };

  if (isPending) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <Loader2 className="animate-spin text-orange-600" size={48} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Alert variant="destructive">
          <Terminal className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>
            Failed to load gift card templates. Please try again later.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!capability.allowed) {
    return (
      <div className="container mx-auto px-4 py-8">
        <CapabilityLockedNotice resource="giftCards" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <main className="container mx-auto px-4 py-8">
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-12 gap-4">
          <div>
            <h1 className="text-4xl font-black text-slate-800 tracking-tight">Gift Card Catalog</h1>
            <p className="text-slate-500 font-bold text-sm mt-2 uppercase tracking-widest">
              Home &gt; Dashboard &gt; Gift Cards &gt; Templates
            </p>
            <div className="mt-3">
              <UsageMeter resource="giftCards" />
            </div>
          </div>
          <Button
            onClick={() => router.push('/dashboard/gift-card/templates/new')}
            disabled={!capability.canCreate}
            className="disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusCircle className="mr-2 h-4 w-4" /> New template
          </Button>
        </header>

        {templates && templates.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5">
            {templates.map((template) => (
              <div
                key={template.id}
                className={
                  template.quotaLocked
                    ? 'relative opacity-50 grayscale'
                    : 'relative'
                }
              >
                {template.quotaLocked ? (
                  <div className="absolute right-3 top-3 z-10">
                    <QuotaLockedBadge />
                  </div>
                ) : null}
                <DashboardGiftCard
                  template={template}
                  onEdit={(id) => router.push(`/dashboard/gift-card/templates/edit/${id}`)}
                  onToggleActive={handleToggleActive}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-24 bg-white rounded-[2.5rem] border border-dashed border-gray-200">
            <Zap className="mx-auto text-gray-200 mb-6" size={64} />
            <h3 className="text-2xl font-black text-gray-900">No Templates Found</h3>
            <p className="text-gray-500 font-bold mt-2">Create a gift card template to start issuing cards.</p>
            <Button
              className="mt-6"
              onClick={() => router.push('/dashboard/gift-card/templates/new')}
            >
              <PlusCircle className="mr-2 h-4 w-4" /> Create template
            </Button>
          </div>
        )}
      </main>

      <TemplateStatusDialog
        open={Boolean(selectedTemplate)}
        onOpenChange={(open) => {
          if (!open && !setTemplateActive.isPending) setSelectedTemplate(null);
        }}
        templateKind="gift card"
        templateName={selectedTemplate?.name}
        action={selectedTemplate?.isActive ? 'deactivate' : 'reactivate'}
        isPending={setTemplateActive.isPending}
        onProceed={handleConfirmToggle}
      />
    </div>
  );
};

export default GiftCardTemplatesPage;
