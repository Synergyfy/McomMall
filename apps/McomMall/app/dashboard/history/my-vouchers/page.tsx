'use client';

import React from 'react';
import { useGetMyVouchers, useGetIncomingVoucherShares, useAcceptVoucherShare, useDeclineVoucherShare, useGetVouchersSharedWithMe } from '@/service/hooks/useVoucherService';
import { HistoryVoucher } from '@/app/dashboard/component/HistoryMarketingCards';
import { useShareLink } from '@/lib/hooks/useShareLink';
import { Loader2, Ticket, Terminal, Users, Check, X, Copy } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function MyVouchersPage() {
  const { myVouchers, isLoading, isError } = useGetMyVouchers();
  const { data: incomingShares } = useGetIncomingVoucherShares();
  const { data: sharedWithMe } = useGetVouchersSharedWithMe();
  const sharedIds = new Set((sharedWithMe ?? []).map((voucher: any) => voucher.id));
  const ownedVouchers = (myVouchers ?? []).filter(voucher => !sharedIds.has(voucher.id));
  const acceptShare = useAcceptVoucherShare();
  const declineShare = useDeclineVoucherShare();
  const { copiedLink, handleShare } = useShareLink();

  const handleAccept = async (shareId: string) => {
    try {
      await acceptShare.mutateAsync(shareId);
      toast.success('Share invitation accepted. You can now use this voucher.');
    } catch (error: any) {
      toast.error(error?.message || 'Could not accept the invitation.');
    }
  };

  const handleDecline = async (shareId: string) => {
    try {
      await declineShare.mutateAsync(shareId);
      toast.success('Share invitation declined.');
    } catch (error: any) {
      toast.error(error?.message || 'Could not decline the invitation.');
    }
  };

  const containerVariants = {
    hidden: { opacity: 1 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.08,
      },
    },
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <main className="container mx-auto px-4 py-8">
        <header className="mb-8 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-4xl font-bold text-slate-800">
              My Vouchers
            </h1>
            <p className="text-sm text-slate-500">
              Home &gt; Dashboard &gt; History &gt; Vouchers
            </p>
          </div>
        </header>

        {incomingShares && incomingShares.length > 0 && (
          <section className="mb-8 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <div className="mb-4 flex items-center gap-2">
              <Users className="h-5 w-5 text-amber-600" />
              <h2 className="text-lg font-bold text-amber-900">Voucher share invitations</h2>
            </div>
            <div className="space-y-3">
              {incomingShares.map((invite) => (
                <div key={invite.id} className="flex flex-col gap-3 rounded-xl border border-amber-100 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold text-gray-900">{invite.voucher?.voucherProduct?.name || 'Voucher'}</p>
                    <p className="text-xs text-gray-500">
                      {invite.voucher?.business?.businessName ? `From ${invite.voucher.business.businessName} · ` : ''}
                      Balance £{Number(invite.voucher?.balance ?? 0).toFixed(2)}
                    </p>
                    <p className="mt-1 text-xs text-amber-700">You must accept before you can spend from this voucher.</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => handleAccept(invite.id)} disabled={acceptShare.isPending || declineShare.isPending} className="bg-green-600 hover:bg-green-700">
                      <Check className="mr-1 h-4 w-4" /> Accept
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleDecline(invite.id)} disabled={acceptShare.isPending || declineShare.isPending}>
                      <X className="mr-1 h-4 w-4" /> Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {sharedWithMe && sharedWithMe.length > 0 && (
          <section className="mb-8">
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-5 w-5 text-slate-600" />
              <h2 className="text-xl font-bold text-slate-800">Shared with me</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {sharedWithMe.map((voucher: any) => (
                <div key={voucher.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">{voucher.voucherProduct?.name || 'Voucher'}</p>
                      <p className="text-xs text-slate-500">{voucher.business?.businessName || 'McomMall'}</p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      £{Number(voucher.balance).toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
                    <code className="flex-1 truncate font-mono text-xs font-bold tracking-wider text-slate-700">{voucher.code}</code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(voucher.code);
                        toast.success('Voucher code copied!');
                      }}
                      className="text-slate-500 hover:text-slate-900"
                      aria-label="Copy voucher code"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {isLoading && (
            <div className="col-span-full py-20 text-center text-slate-500 font-bold">
              <Loader2 className="animate-spin text-orange-500 mx-auto mb-4" size={48} />
              Loading your vouchers...
            </div>
          )}
          {isError && (
            <div className="col-span-full py-20">
              <Alert variant="destructive">
                <Terminal className="h-4 w-4" />
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>Error loading your vouchers. Please try again later.</AlertDescription>
              </Alert>
            </div>
          )}
          {ownedVouchers.map(voucher => (
            <HistoryVoucher
              key={voucher.id}
              voucher={voucher}
              onShare={(id) => handleShare('voucher', id)}
              isShared={copiedLink === voucher.id}
            />
          ))}
          {!isLoading && ownedVouchers.length === 0 && (
            <div className="col-span-full py-20 text-center text-slate-500 bg-white rounded-3xl border-2 border-dashed border-gray-200">
              <Ticket className="mx-auto mb-4 text-gray-300" size={48} />
              <p className="font-bold">No vouchers found.</p>
              <p className="text-xs mt-1">You haven't purchased any vouchers yet.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}