"use client";

import { useState } from "react";
import {
  useGetMyPurchases,
  useGetIncomingGiftCardShares,
  useAcceptGiftCardShare,
  useDeclineGiftCardShare,
  useGetGiftCardsSharedWithMe,
} from "@/service/gift-card/hook";
import { MyPurchase } from "@/service/gift-card/types";
import { Gift, Loader2, Terminal, Users, Check, X, Copy } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { CURRENCY } from "@/lib/utils";
import dynamic from "next/dynamic";
const HistoryGiftCard = dynamic(() => import("@/app/dashboard/component/HistoryMarketingCards").then(mod => mod.HistoryGiftCard), {
  loading: () => <div className="aspect-[1.58/1] w-full bg-slate-100 animate-pulse rounded-[2rem]" />,
  ssr: false
});
import ReloadModal from "./components/ReloadModal";
import { useShareLink } from "@/lib/hooks/useShareLink";

const GiftCardHistoryPage = () => {
  const { data: purchases, isPending, isError } = useGetMyPurchases();
  const { data: incomingShares } = useGetIncomingGiftCardShares();
  const { data: sharedWithMe } = useGetGiftCardsSharedWithMe();
  const acceptShare = useAcceptGiftCardShare();
  const declineShare = useDeclineGiftCardShare();
  const [selectedPurchase, setSelectedPurchase] = useState<MyPurchase | null>(
    null
  );
  const { copiedLink, handleShare } = useShareLink();

  const handleAccept = async (shareId: string) => {
    try {
      await acceptShare.mutateAsync(shareId);
      toast.success("Share invitation accepted. You can now use this gift card.");
    } catch (error: any) {
      toast.error(error?.message || "Could not accept the invitation.");
    }
  };

  const handleDecline = async (shareId: string) => {
    try {
      await declineShare.mutateAsync(shareId);
      toast.success("Share invitation declined.");
    } catch (error: any) {
      toast.error(error?.message || "Could not decline the invitation.");
    }
  };

  if (isPending) {
    return (
      <div className="flex justify-center items-center h-96">
        <Loader2 className="animate-spin text-orange-500" size={48} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Alert variant="destructive">
          <Terminal className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>Failed to load gift card history. Please try again later.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <main className="container mx-auto px-4 py-8">
        {incomingShares && incomingShares.length > 0 && (
          <section className="mb-10 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <div className="mb-4 flex items-center gap-2">
              <Users className="h-5 w-5 text-amber-600" />
              <h2 className="text-lg font-bold text-amber-900">
                Gift card share invitations
              </h2>
            </div>
            <div className="space-y-3">
              {incomingShares.map((invite) => (
                <div
                  key={invite.id}
                  className="flex flex-col gap-3 rounded-xl border border-amber-100 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-semibold text-gray-900">
                      {invite.giftCard?.template?.name || "Gift Card"}
                    </p>
                    <p className="text-xs text-gray-500">
                      {invite.giftCard?.purchaseBusiness?.businessName
                        ? `From ${invite.giftCard.purchaseBusiness.businessName} · `
                        : ""}
                      Balance {CURRENCY}
                      {Number(invite.giftCard?.currentBalance ?? 0).toFixed(2)}
                    </p>
                    <p className="mt-1 text-xs text-amber-700">
                      You must accept before you can spend from this card.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleAccept(invite.id)}
                      disabled={acceptShare.isPending || declineShare.isPending}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      <Check className="mr-1 h-4 w-4" /> Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDecline(invite.id)}
                      disabled={acceptShare.isPending || declineShare.isPending}
                    >
                      <X className="mr-1 h-4 w-4" /> Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {sharedWithMe && sharedWithMe.length > 0 && (
          <section className="mb-10">
            <div className="mb-4 flex items-center gap-2">
              <Users className="h-5 w-5 text-slate-600" />
              <h2 className="text-xl font-bold text-slate-800">
                Shared with me
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {sharedWithMe.map((card) => (
                <div
                  key={card.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">
                        {card.template?.name || "Gift Card"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {card.purchaseBusiness?.businessName || "McomMall"}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      {CURRENCY}
                      {Number(card.currentBalance).toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
                    <code className="flex-1 truncate font-mono text-xs font-bold tracking-wider text-slate-700">
                      {card.code}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(card.code);
                        toast.success("Gift card code copied!");
                      }}
                      className="text-slate-500 hover:text-slate-900"
                      aria-label="Copy gift card code"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">
                    Use this code at checkout. Expires{" "}
                    {card.expiryDate
                      ? new Date(card.expiryDate).toLocaleDateString()
                      : "never"}
                    .
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        <header className="mb-8">
          <h1 className="text-4xl font-black text-slate-800 tracking-tight">Gift Card History</h1>
          <p className="text-slate-500 font-bold text-sm mt-2 uppercase tracking-widest">
            Home &gt; Dashboard &gt; History
          </p>
        </header>

        {purchases && purchases.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 md:gap-12">
            {purchases.map((purchase: MyPurchase) => (
              <HistoryGiftCard
                key={purchase.id}
                purchase={purchase}
                onShare={(id) => handleShare('giftcard', id)}
                onReload={setSelectedPurchase}
                isShared={copiedLink === purchase.id}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-24 bg-white rounded-[2.5rem] border border-dashed border-gray-200">
            <Gift className="mx-auto text-gray-200 mb-6" size={64} />
            <h3 className="text-2xl font-black text-gray-900">No Gift Cards Yet</h3>
            <p className="text-gray-500 font-bold mt-2">You haven't purchased any gift cards.</p>
          </div>
        )}
      </main>

      {selectedPurchase && (
        <ReloadModal
          purchase={selectedPurchase}
          onClose={() => setSelectedPurchase(null)}
        />
      )}
    </div>
  );
};

export default GiftCardHistoryPage;
