'use client';

import React, { useState } from 'react';
import { useGetCouponProducts, useSetCouponProductActive } from '@/service/coupon-products/hooks';
import { CouponProduct } from '@/service/coupon-products/types';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Terminal, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { CouponProductCard } from '@/app/dashboard/coupons/components/CouponProductCard';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { TemplateStatusDialog } from '@/components/templates/TemplateStatusDialog';

const CouponProductsPage = () => {
  const { data: couponProducts, isLoading, isError } = useGetCouponProducts();
  const setCouponProductActive = useSetCouponProductActive();
  const router = useRouter();
  const [selectedProduct, setSelectedProduct] = useState<CouponProduct | null>(null);

  const handleShowToggle = (productId: string) => {
    const product = couponProducts?.find((item) => item.id === productId);
    if (product) setSelectedProduct(product);
  };

  const handleConfirmToggle = async () => {
    if (!selectedProduct) return;
    const nextEnabled = !selectedProduct.isEnabled;
    try {
      await setCouponProductActive.mutateAsync({
        id: selectedProduct.id,
        isEnabled: nextEnabled,
      });
      toast.success(
        nextEnabled
          ? 'Coupon template reactivated and available in the marketplace again.'
          : 'Coupon template deactivated. Existing coupons still work.',
      );
      setSelectedProduct(null);
    } catch (error: any) {
      toast.error(
        error?.message ||
          `Failed to ${nextEnabled ? 'reactivate' : 'deactivate'} coupon template.`,
      );
    }
  };

  if (isLoading) {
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
          <AlertDescription>Failed to load coupon products. Please try again later.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <main className="container mx-auto px-4 py-8">
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-12 gap-4">
          <div>
            <h1 className="text-4xl font-black text-slate-800 tracking-tight">Coupon Products</h1>
            <p className="text-slate-500 font-bold text-sm mt-2 uppercase tracking-widest">
              Home &gt; Dashboard &gt; Coupons &gt; Management
            </p>
          </div>
          <Button onClick={() => router.push('/dashboard/coupons/products/new')}>
            <Plus className="mr-2 h-4 w-4" /> New coupon product
          </Button>
        </header>

        {couponProducts && couponProducts.length > 0 ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-12">
            {couponProducts.map((product) => (
              <CouponProductCard
                key={product.id}
                product={product}
                onToggleActive={handleShowToggle}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-24 bg-white rounded-[2.5rem] border border-dashed border-gray-200">
            <Zap className="mx-auto text-gray-200 mb-6" size={64} />
            <h3 className="text-2xl font-black text-gray-900">No Coupon Templates</h3>
            <p className="text-gray-500 font-bold mt-2">Create a coupon product to start selling coupon bundles.</p>
            <Button
              className="mt-6"
              onClick={() => router.push('/dashboard/coupons/products/new')}
            >
              <Plus className="mr-2 h-4 w-4" /> Create coupon product
            </Button>
          </div>
        )}

        <TemplateStatusDialog
          open={Boolean(selectedProduct)}
          onOpenChange={(open) => {
            if (!open && !setCouponProductActive.isPending) setSelectedProduct(null);
          }}
          templateKind="coupon"
          templateName={selectedProduct?.name}
          action={selectedProduct?.isEnabled ? 'deactivate' : 'reactivate'}
          isPending={setCouponProductActive.isPending}
          onProceed={handleConfirmToggle}
        />
      </main>
    </div>
  );
};

export default CouponProductsPage;
