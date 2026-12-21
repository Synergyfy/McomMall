"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Palmtree, CreditCard, Wallet } from "lucide-react";
import {
  useInitiateVoucherPurchase,
  useVerifyVoucherPurchase,
} from "@/service/hooks/useVoucherService";
import {
  InitiateVoucherPurchaseDto,
  Voucher,
} from "@/service/vouchers/types";
import { PayPalCheckoutButton } from "@/components/PayPalCheckoutButton";
import { StripeCheckoutForm } from "@/components/StripeCheckoutForm";
import { CURRENCY } from "@/lib/utils";
import { getPaymentErrorInfo, showPaymentError } from "@/lib/payment-errors";
import {
  buildPayPalReturnUrls,
  storePendingPayPalPurchase,
} from "@/lib/paypal-return";
import { usePaymentFlow } from "@mcommall/payments";

type VoucherPaymentProvider = "stripe" | "paypal" | "mcom_wallet";

interface VoucherPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  purchaseDetails: Omit<InitiateVoucherPurchaseDto, "paymentProvider">;
  onSuccess: (voucher: Voucher) => void;
}

interface VoucherInitiation {
  provider: VoucherPaymentProvider;
  clientSecret?: string;
  orderId?: string;
  approvalUrl?: string | null;
  transactionId?: string;
  holdId?: string;
  expiresAt?: string;
}

const VoucherPaymentForm = ({
  purchaseDetails,
  onSuccess,
  onClose,
}: {
  purchaseDetails: Omit<InitiateVoucherPurchaseDto, "paymentProvider">;
  onSuccess: (voucher: Voucher) => void;
  onClose: () => void;
}) => {
  const initiatePurchase = useInitiateVoucherPurchase();
  const verifyPurchase = useVerifyVoucherPurchase();
  const [paymentProvider, setPaymentProvider] =
    useState<VoucherPaymentProvider>("stripe");
  const [error, setError] = useState<string | null>(null);

  const flow = usePaymentFlow<VoucherInitiation, Voucher>({
    initiate: async () => {
      const { returnUrl, cancelUrl } = buildPayPalReturnUrls();
      const details: InitiateVoucherPurchaseDto = {
        ...purchaseDetails,
        paymentProvider,
        returnUrl,
        cancelUrl,
      };
      const response = (await initiatePurchase.mutateAsync(
        details
      )) as VoucherInitiation;
      if (paymentProvider === "paypal") {
        storePendingPayPalPurchase(
          "voucher",
          details as unknown as Record<string, unknown>
        );
      }
      return response;
    },
    confirm: async (transactionId) => {
      return verifyPurchase.mutateAsync({
        paymentProvider,
        transactionId,
        purchaseDetails: { ...purchaseDetails, paymentProvider },
      });
    },
    onSuccess: (voucher) => onSuccess(voucher),
    onError: (err) => {
      setError(getPaymentErrorInfo(err).message);
      showPaymentError(err);
    },
  });

  const resetPayment = () => {
    flow.reset();
    setError(null);
  };

  const isInitiating = flow.status === "initiating";
  const isVerifying = flow.status === "confirming";
  const clientSecret = flow.handle?.clientSecret;
  const paypalOrderId = flow.handle?.orderId;
  const paypalApprovalUrl = flow.handle?.approvalUrl ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (paymentProvider === "stripe" && clientSecret) {
      return;
    }

    const initiationRes = await flow.start();
    if (!initiationRes) return;

    if (paymentProvider === "mcom_wallet") {
      const transactionId = initiationRes.transactionId || initiationRes.holdId;
      if (!transactionId) {
        setError("MCOM Wallet did not return a payment reference.");
        return;
      }
      await flow.confirm(transactionId);
      return;
    }

    if (paymentProvider === "paypal" && !initiationRes.orderId) {
      setError("PayPal order could not be created.");
    }
  };

  if (clientSecret) {
    return (
      <div className="space-y-4">
        <StripeCheckoutForm
          clientSecret={clientSecret}
          onPaymentSuccess={(paymentIntentId) => flow.confirm(paymentIntentId)}
        />
        {isVerifying && (
          <p className="flex items-center justify-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Issuing your voucher…
          </p>
        )}
        {error && <p className="text-sm text-red-500">{error}</p>}
        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            onClick={resetPayment}
            disabled={isVerifying}
          >
            Choose another payment method
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-6 flex flex-wrap justify-center gap-2">
        <Button
          type="button"
          onClick={() => {
            resetPayment();
            setPaymentProvider("stripe");
          }}
          variant={paymentProvider === "stripe" ? "default" : "outline"}
          className={paymentProvider === "stripe" ? "bg-orange-600" : ""}
        >
          <CreditCard className="mr-2 h-4 w-4" /> Card
        </Button>
        <Button
          type="button"
          onClick={() => {
            resetPayment();
            setPaymentProvider("paypal");
          }}
          variant={paymentProvider === "paypal" ? "default" : "outline"}
        >
          <Palmtree className="mr-2 h-4 w-4" /> PayPal
        </Button>
        <Button
          type="button"
          onClick={() => {
            resetPayment();
            setPaymentProvider("mcom_wallet");
          }}
          variant={paymentProvider === "mcom_wallet" ? "default" : "outline"}
        >
          <Wallet className="mr-2 h-4 w-4" /> MCOM Wallet
        </Button>
      </div>

      {paypalOrderId && (
        <div className="mb-4 flex justify-center">
          <PayPalCheckoutButton
            orderID={paypalOrderId}
            approvalUrl={paypalApprovalUrl}
            onPaymentSuccess={(orderId) => flow.confirm(orderId)}
          />
        </div>
      )}

      {paymentProvider === "mcom_wallet" && !paypalOrderId && (
        <p className="mb-4 rounded-md border border-orange-100 bg-orange-50 p-3 text-sm text-orange-800">
          Your MCOM Wallet will be charged when you press Pay. Wallet payments
          are processed by MCOM Pay and the standard processing fee applies.
        </p>
      )}

      {paymentProvider === "stripe" && (
        <p className="mb-4 rounded-md border border-slate-100 bg-slate-50 p-3 text-sm text-slate-600">
          You will enter your card details on the next step. Card data is
          handled by MCOM Pay / Stripe and never stored by MCOM Mall.
        </p>
      )}

      {error && <p className="mb-4 text-sm text-red-500">{error}</p>}

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          disabled={isInitiating || isVerifying}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isInitiating || isVerifying || !!paypalOrderId}
          className="bg-orange-600 hover:bg-orange-700"
        >
          {(isInitiating || isVerifying) && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          )}
          {paymentProvider === "stripe"
            ? "Continue to card payment"
            : paymentProvider === "paypal"
              ? "Continue with PayPal"
              : `Pay ${CURRENCY}${Number(purchaseDetails.amount).toFixed(2)}`}
        </Button>
      </div>
    </form>
  );
};

const VoucherPaymentModal = ({
  isOpen,
  onClose,
  purchaseDetails,
  onSuccess,
}: VoucherPaymentModalProps) => {
  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Complete Your Voucher Purchase</DialogTitle>
          <DialogDescription>
            Securely pay {CURRENCY}
            {Number(purchaseDetails.amount).toFixed(2)} for your voucher.
          </DialogDescription>
        </DialogHeader>
        <VoucherPaymentForm
          purchaseDetails={purchaseDetails}
          onSuccess={onSuccess}
          onClose={onClose}
        />
      </DialogContent>
    </Dialog>
  );
};

export default VoucherPaymentModal;
