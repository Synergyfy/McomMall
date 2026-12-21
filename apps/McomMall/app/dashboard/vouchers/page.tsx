'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Ticket,
  Percent,
  Clock,
  Users,
  BarChart2,
  Plus,
  Play,
  Pause,
  Trash2,
  Calendar,
  Layers,
  ArrowRight,
  TrendingUp,
  Inbox,
  Sparkles,
  SlidersHorizontal,
  PlusCircle,
  HelpCircle,
  FileText,
  Gift
} from 'lucide-react';
import { toast } from 'sonner';
import Link from 'next/link';

import {
  useGetVoucherProducts,
  useSetVoucherProductActive,
  useGetSoldVouchers
} from '@/service/hooks/useVoucherService';
import { VoucherProduct } from '@/service/vouchers/types';
import { useCapability } from '@/components/capability/CapabilityProvider';
import { UsageMeter } from '@/components/capability/UsageMeter';
import { CapabilityLockedNotice } from '@/components/capability/CapabilityLockedNotice';
import { QuotaLockedBadge } from '@/components/capability/QuotaLockedBadge';
import { TemplateStatusDialog } from '@/components/templates/TemplateStatusDialog';

type TabType = 'active' | 'drafts' | 'expired' | 'redeemed' | 'scheduled';

export default function VoucherDashboard() {
  const router = useRouter();
  const capability = useCapability('vouchers');
  const [activeTab, setActiveTab] = useState<TabType>('active');
  const { voucherProducts, isLoading: isProductsLoading, mutate: refetchProducts } = useGetVoucherProducts();
  const { soldVouchers, isLoading: isSoldLoading } = useGetSoldVouchers();
  const setVoucherProductActive = useSetVoucherProductActive();
  const [selectedProduct, setSelectedProduct] = useState<VoucherProduct | null>(null);

  const displayedProducts = useMemo(() => {
    const list = voucherProducts ?? [];
    return list.filter(p => {
      // Expose fallback for items created prior to adding voucherType columns
      const pStatus = p.status || (p.isEnabled ? 'active' : 'draft');
      if (activeTab === 'active') return pStatus === 'active' && p.isEnabled !== false;
      if (activeTab === 'drafts') {
        return (
          pStatus === 'draft' ||
          pStatus === 'inactive' ||
          pStatus === 'archived' ||
          p.isEnabled === false
        );
      }
      if (activeTab === 'expired') return pStatus === 'expired' || (p.expiryDate && new Date(p.expiryDate) < new Date());
      if (activeTab === 'scheduled') return pStatus === 'scheduled';
      if (activeTab === 'redeemed') return false; // Handled separately if showing claimed logs
      return true;
    });
  }, [voucherProducts, activeTab]);

  const activeCount = useMemo(() => {
    const list = voucherProducts ?? [];
    return list.filter(
      (p) =>
        (p.status || (p.isEnabled ? 'active' : 'draft')) === 'active' &&
        !p.adminDisabled &&
        (!p.approvalStatus || p.approvalStatus === 'approved'),
    ).length;
  }, [voucherProducts]);

  // Deactivate / reactivate a voucher template with a confirmation modal
  const handleShowToggleStatus = (product: VoucherProduct) => {
    setSelectedProduct(product);
  };

  const handleConfirmToggleStatus = async () => {
    if (!selectedProduct) return;
    const nextEnabled = selectedProduct.isEnabled === false;
    try {
      await setVoucherProductActive.mutateAsync({
        id: selectedProduct.id,
        isEnabled: nextEnabled,
      });
      toast.success(
        nextEnabled
          ? 'Voucher template reactivated and available in the marketplace again.'
          : 'Voucher template deactivated. Existing vouchers still work.',
      );
      setSelectedProduct(null);
      refetchProducts();
    } catch (error: any) {
      toast.error(
        error?.message ||
          `Failed to ${nextEnabled ? 'reactivate' : 'deactivate'} voucher template.`,
      );
    }
  };

  return (
    <div className="w-full min-h-screen bg-[#f8f9ff] text-[#0b1c30] p-4 md:p-10 space-y-8 max-w-7xl mx-auto pb-24">
      {!capability.allowed ? (
        <CapabilityLockedNotice resource="vouchers" />
      ) : (
      <>
      {/* Top Header */}
      <div className="flex justify-between items-center pb-4 border-b border-[#e2bfb0]/30">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-primary">Vouchers</h1>
          <p className="text-sm text-[#5f5e5e] font-medium mt-1">Create, distribute, and track your local merchant vouchers</p>
          <div className="mt-3">
            <UsageMeter resource="vouchers" />
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push('/dashboard/vouchers/new')}
            disabled={!capability.canCreate}
            className="hidden md:flex items-center gap-2 px-6 py-3 bg-primary-container text-white rounded-full font-bold text-xs shadow-md hover:scale-105 active:scale-95 transition-all disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusCircle size={16} />
            Create Voucher
          </button>
        </div>
      </div>

      {/* Summary Bento Row */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Metric Card 1 */}
        <div className="md:col-span-4 bg-white border border-[#e2e8f0] rounded-2xl p-6 shadow-sm flex flex-col justify-between hover:translate-y-[-2px] hover:shadow-md transition-all">
          <div>
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider block">Total Active Campaigns</span>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-4xl font-black text-[#0b1c30] font-stat-lg">{activeCount}</span>
              <span className="text-primary font-bold text-xs bg-[#ffdbcc]/50 px-2 py-0.5 rounded-full">Live</span>
            </div>
          </div>
          <div className="mt-6 flex -space-x-2">
            <div className="w-8 h-8 rounded-full border-2 border-white bg-primary-fixed flex items-center justify-center text-[9px] font-black text-on-primary-fixed shadow-sm">DISC</div>
            <div className="w-8 h-8 rounded-full border-2 border-white bg-surface-container-highest flex items-center justify-center text-[9px] font-black text-primary shadow-sm">BOGO</div>
            <div className="w-8 h-8 rounded-full border-2 border-white bg-tertiary-fixed flex items-center justify-center text-[9px] font-black text-on-tertiary-fixed shadow-sm">FREE</div>
          </div>
        </div>

        {/* Metric Card 2 (Recent redemptions feed) */}
        <div className="md:col-span-8 bg-white border border-[#e2e8f0] rounded-2xl p-6 shadow-sm hover:translate-y-[-2px] hover:shadow-md transition-all">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-sm font-bold text-[#0b1c30] uppercase tracking-wide">Recent Redemptions</h2>
            <button className="text-primary font-bold text-xs hover:underline flex items-center gap-1">
              View Analytics <ArrowRight size={14} />
            </button>
          </div>
          <div className="space-y-3 max-h-[140px] overflow-y-auto pr-1">
            {soldVouchers && soldVouchers.length > 0 ? (
              soldVouchers.slice(0, 3).map((v) => (
                <div key={v.id} className="flex items-center justify-between p-3 bg-[#f8f9ff] rounded-xl border border-slate-100">
                  <div className="flex items-center gap-3">
                    <span className="p-2 bg-[#ffdbcc] text-primary rounded-lg">
                      <Ticket size={16} />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-slate-800">{v.voucherProduct?.name || 'Voucher Redeemed'}</p>
                      <p className="text-[10px] text-slate-400">
                        Code: {v.code} • Claimed by {v.recipientName || v.recipientEmail || 'Customer'}
                      </p>
                    </div>
                  </div>
                  <span className="text-primary font-black text-xs">
                    {v.voucherProduct?.valueType === 'percentage' ? `-${v.voucherProduct?.value}%` : `-$${v.initialValue}`}
                  </span>
                </div>
              ))
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                No vouchers redeemed yet.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200/50">
        {([
          { id: 'active', label: 'Active' },
          { id: 'drafts', label: 'Inactive / Drafts' },
          { id: 'expired', label: 'Expired' },
          { id: 'scheduled', label: 'Scheduled' }
        ] as { id: TabType; label: string }[]).map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-5 py-2 rounded-full font-bold text-xs transition-all whitespace-nowrap active:scale-95 duration-100 ${
              activeTab === tab.id
                ? 'bg-primary-container text-white shadow-sm'
                : 'text-[#5a4136] hover:bg-slate-200/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Voucher Cards list */}
      <div className="space-y-4">
        <AnimatePresence mode="wait">
          {displayedProducts.length > 0 ? (
            <motion.div 
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-4"
            >
              {displayedProducts.map((p) => {
                const isPromo = p.voucherType === 'promotional_coupon';
                const isGift = p.voucherType === 'gift_voucher';
                const expiryString = p.expiryDate 
                  ? `Ends ${new Date(p.expiryDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
                  : 'Perpetual';

                return (
                  <div 
                    key={p.id}
                    className={`bg-white border border-[#e2e8f0] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:shadow-md hover:border-primary-container/20 group transition-all ${p.quotaLocked ? 'opacity-50 grayscale' : ''}`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border overflow-hidden ${
                        p.backgroundImage
                          ? 'border-slate-200 bg-slate-100'
                          : isGift ? 'bg-amber-50 border-amber-200 text-amber-600' : 'bg-orange-50 border-orange-200 text-primary'
                      }`}>
                        {p.backgroundImage ? (
                          <img
                            src={p.backgroundImage}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : isGift ? (
                          <Gift size={24} />
                        ) : (
                          <Percent size={24} />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-extrabold text-[#0b1c30] text-sm group-hover:text-primary transition-colors">
                            {p.name}
                          </h3>
                          {p.quotaLocked ? <QuotaLockedBadge /> : null}
                          <span
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wide ${
                              p.adminDisabled
                                ? 'bg-slate-200 text-slate-700'
                                : p.approvalStatus === 'pending'
                                  ? 'bg-amber-100 text-amber-800'
                                  : p.approvalStatus === 'rejected'
                                    ? 'bg-red-100 text-red-700'
                                    : p.isEnabled
                                      ? 'bg-green-100 text-green-700'
                                      : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {p.adminDisabled
                              ? 'Delisted'
                              : p.approvalStatus === 'pending'
                                ? 'Pending approval'
                                : p.approvalStatus === 'rejected'
                                  ? 'Rejected'
                                  : p.isEnabled
                                    ? 'Live'
                                    : 'Inactive'}
                          </span>
                        </div>
                        <p className="text-xs text-[#5a4136] mt-1 line-clamp-2">{p.description || 'No description provided.'}</p>
                        
                        <div className="flex items-center gap-4 text-[10px] text-[#5f5e5e] font-bold uppercase tracking-wider mt-3">
                          <span className="flex items-center gap-1">
                            <Clock size={12} className="text-slate-400" />
                            {expiryString}
                          </span>
                          <span className="flex items-center gap-1">
                            <Users size={12} className="text-slate-400" />
                            {p.distributionChannels?.join(', ') || 'storefront'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 border-t border-slate-100 pt-3 md:pt-0 md:border-none justify-end">
                      <button
                        onClick={() => router.push(`/dashboard/vouchers/products/edit/${p.id}`)}
                        className="px-4 py-2 rounded-xl border border-[#ff6900] text-[#ff6900] font-bold text-xs hover:bg-[#ff6900]/5 active:scale-95 transition-all"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleShowToggleStatus(p)}
                        className={`px-4 py-2 rounded-xl font-bold text-xs active:scale-95 transition-all ${
                          p.isEnabled !== false && (p.status || (p.isEnabled ? 'active' : 'draft')) === 'active'
                            ? 'bg-red-50 text-red-700 hover:bg-red-100'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {p.isEnabled !== false && (p.status || (p.isEnabled ? 'active' : 'draft')) === 'active'
                          ? 'Deactivate'
                          : 'Reactivate'}
                      </button>
                      <button
                        onClick={() => router.push(`/dashboard/vouchers/${p.id}/analytics`)}
                        className="p-2.5 text-slate-400 hover:text-primary hover:bg-[#ffdbcc]/30 rounded-xl active:scale-95 transition-all"
                        title="Attribution Analytics"
                      >
                        <BarChart2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-8 border-2 border-dashed border-slate-200 rounded-3xl p-12 flex flex-col items-center text-center bg-white"
            >
              <div className="w-16 h-16 bg-[#eff4ff] rounded-full flex items-center justify-center mb-4 text-[#5f5e5e]">
                <Inbox size={32} />
              </div>
              <h4 className="font-extrabold text-[#0b1c30] text-sm">No Voucher Campaigns</h4>
              <p className="text-xs text-[#5f5e5e] max-w-xs mt-1 mb-6">Create a dynamic voucher campaign to trigger local engagement and boost storefront conversions.</p>
              <button 
                onClick={() => router.push('/dashboard/vouchers/new')}
                className="px-6 py-3 bg-primary-container text-white font-bold rounded-full text-xs shadow-md hover:scale-105 active:scale-95 transition-all"
              >
                Create Voucher
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Floating Action Button (FAB) for Mobile Creator trigger */}
      <button 
        onClick={() => router.push('/dashboard/vouchers/new')}
        className="fixed bottom-24 right-6 md:bottom-10 md:right-10 w-14 h-14 rounded-full bg-primary-container text-white shadow-[0_10px_25px_-5px_rgba(255,105,0,0.4)] flex items-center justify-center z-50 hover:scale-110 active:scale-90 transition-all group border-2 border-white/20"
      >
        <Plus size={24} />
        <span className="absolute right-full mr-4 px-3 py-1.5 bg-[#213145] text-white text-[10px] font-bold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-md">
          Create Voucher
        </span>
      </button>
      <TemplateStatusDialog
        open={Boolean(selectedProduct)}
        onOpenChange={(open) => {
          if (!open && !setVoucherProductActive.isPending) setSelectedProduct(null);
        }}
        templateKind="voucher"
        templateName={selectedProduct?.name}
        action={
          selectedProduct?.isEnabled !== false &&
          (selectedProduct?.status || 'active') === 'active'
            ? 'deactivate'
            : 'reactivate'
        }
        isPending={setVoucherProductActive.isPending}
        onProceed={handleConfirmToggleStatus}
      />
      </>
      )}
    </div>
  );
}
