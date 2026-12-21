'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  useGetVoucherProducts,
  useSetVoucherProductActive,
} from '@/service/hooks/useVoucherService';
import { VoucherProduct } from '@/service/vouchers/types';
import { toast } from 'sonner';
import { DashboardVoucher } from '@/app/dashboard/component/DashboardMarketingCards';
import { Ticket } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { TemplateStatusDialog } from '@/components/templates/TemplateStatusDialog';

export default function VoucherProductsPage() {
  const router = useRouter();
  const { voucherProducts, isLoading, isError } = useGetVoucherProducts();
  const setProductActive = useSetVoucherProductActive();
  const [selectedProduct, setSelectedProduct] = useState<VoucherProduct | null>(
    null,
  );

  const handleShowToggle = (id: string) => {
    const product = voucherProducts?.find((item) => item.id === id);
    if (product) setSelectedProduct(product);
  };

  const handleConfirmToggle = async () => {
    if (!selectedProduct) return;
    const nextEnabled = !selectedProduct.isEnabled;
    try {
      await setProductActive.mutateAsync({
        id: selectedProduct.id,
        isEnabled: nextEnabled,
      });
      toast.success(
        nextEnabled
          ? 'Voucher template reactivated and available in the marketplace again.'
          : 'Voucher template deactivated. Existing vouchers still work.',
      );
      setSelectedProduct(null);
    } catch (error: any) {
      toast.error(
        error?.message ||
          `Failed to ${nextEnabled ? 'reactivate' : 'deactivate'} voucher template.`,
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <main className="container mx-auto px-4 py-8">
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-12 gap-4">
          <div>
            <h1 className="text-4xl font-black text-slate-800 tracking-tight">Voucher Products</h1>
            <p className="text-slate-500 font-bold text-sm mt-2 uppercase tracking-widest">
              Home &gt; Dashboard &gt; Vouchers &gt; Management
            </p>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {isLoading && (
            <div className="col-span-full py-20 text-center text-slate-500 font-bold">
              Loading voucher products...
            </div>
          )}
          {isError && (
            <div className="col-span-full py-20 text-center text-red-500 font-bold">
              Error loading voucher products.
            </div>
          )}
          {voucherProducts?.map((product) => (
            <DashboardVoucher
              key={product.id}
              product={product}
              onEdit={(id) => router.push(`/dashboard/vouchers/products/edit/${id}`)}
              onToggleActive={handleShowToggle}
            />
          ))}
          {!isLoading && voucherProducts?.length === 0 && (
            <div className="col-span-full py-20 text-center text-slate-500 bg-white rounded-3xl border-2 border-dashed border-gray-200">
              <Ticket className="mx-auto mb-4 text-gray-300" size={48} />
              <p className="font-bold">No voucher products found.</p>
              <p className="text-xs mt-1">Create a voucher campaign to start selling vouchers.</p>
            </div>
          )}
        </div>
      </main>

      <TemplateStatusDialog
        open={Boolean(selectedProduct)}
        onOpenChange={(open) => {
          if (!open && !setProductActive.isPending) setSelectedProduct(null);
        }}
        templateKind="voucher"
        templateName={selectedProduct?.name}
        action={selectedProduct?.isEnabled !== false ? 'deactivate' : 'reactivate'}
        isPending={setProductActive.isPending}
        onProceed={handleConfirmToggle}
      />
    </div>
  );
}
