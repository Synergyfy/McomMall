"use client";

import { useState, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader, QrCode, X } from "lucide-react";
import { Html5QrcodeScanner } from "html5-qrcode";
import { motion } from "framer-motion";
import type { CheckoutInstrumentOtpChallenge } from "@/service/instruments/types";
import CheckoutInstrumentOtpDialog from "./CheckoutInstrumentOtpDialog";

export type VoucherBalanceCheckResult =
  | number
  | CheckoutInstrumentOtpChallenge
  | void;

interface VoucherInputProps {
  onCheckBalance: (code: string) => Promise<VoucherBalanceCheckResult>;
  onVerifyOtp?: (code: string, otp: string) => Promise<number | void>;
  onApply: (code: string, amount: number) => void;
  isLoading: boolean;
  title?: string;
  placeholder?: string;
  defaultCode?: string;
}

function extractErrorMessage(error: any, fallback: string): string {
  const message =
    error?.response?.data?.message || error?.message || fallback;
  return Array.isArray(message) ? message.join(", ") : String(message);
}

export default function VoucherInput({
  onCheckBalance,
  onVerifyOtp,
  onApply,
  isLoading,
  title = 'voucher',
  placeholder = 'Enter voucher code',
  defaultCode,
}: VoucherInputProps) {
  const [code, setCode] = useState(defaultCode ?? '');
  const [balance, setBalance] = useState<number | null>(null);
  const [redemptionAmount, setRedemptionAmount] = useState<number | string>("");
  const [showScanner, setShowScanner] = useState(false);
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const checkedDefaultRef = useRef<string | null>(null);

  const [otpOpen, setOtpOpen] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [emailHint, setEmailHint] = useState("");
  const [otpMessage, setOtpMessage] = useState<string | undefined>();
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const applyBalanceResult = (
    result: VoucherBalanceCheckResult,
    checkedCode: string
  ) => {
    if (typeof result === "number") {
      setBalance(result);
      setRedemptionAmount(result.toFixed(2));
      setOtpOpen(false);
      return;
    }
    if (typeof result === "object" && result !== null && result.requiresOtp) {
      setOtpCode(checkedCode);
      setEmailHint(result.emailHint || "");
      setOtpMessage(result.message);
      setOtp("");
      setOtpError(null);
      setOtpOpen(true);
    }
  };

  const handleCheckBalance = async () => {
    if (!code) return;
    try {
      const result = await onCheckBalance(code);
      applyBalanceResult(result, code);
    } catch (error) {
      setOtpError(extractErrorMessage(error, "Could not check this voucher."));
    }
  };

  const handleVerifyOtp = async () => {
    if (!onVerifyOtp || !otpCode) return;
    if (otp.length !== 6) {
      setOtpError("Enter the 6-digit verification code.");
      return;
    }
    setOtpError(null);
    setIsVerifying(true);
    try {
      const newBalance = await onVerifyOtp(otpCode, otp);
      if (typeof newBalance === "number") {
        setBalance(newBalance);
        setRedemptionAmount(newBalance.toFixed(2));
        setOtpOpen(false);
        setOtp("");
      }
    } catch (error) {
      setOtpError(extractErrorMessage(error, "Invalid verification code."));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpCode) return;
    setIsResending(true);
    setOtpError(null);
    try {
      const result = await onCheckBalance(otpCode);
      if (typeof result === "object" && result !== null && result.requiresOtp) {
        setEmailHint(result.emailHint || emailHint);
        setOtpMessage(result.message);
        setOtp("");
      } else if (typeof result === "number") {
        setBalance(result);
        setRedemptionAmount(result.toFixed(2));
        setOtpOpen(false);
      }
    } catch (error) {
      setOtpError(extractErrorMessage(error, "Could not resend the code."));
    } finally {
      setIsResending(false);
    }
  };

  const handleApply = () => {
    if (code && redemptionAmount) {
      onApply(code, Number(redemptionAmount));
    }
  };

  useEffect(() => {
    if (!defaultCode || checkedDefaultRef.current === defaultCode) return;
    checkedDefaultRef.current = defaultCode;
    setCode(defaultCode);
    onCheckBalance(defaultCode)
      .then((result) => {
        if (typeof result === "number") {
          setBalance(result);
          setRedemptionAmount(result.toFixed(2));
        } else if (typeof result === "object" && result !== null && result.requiresOtp) {
          setOtpCode(defaultCode);
          setEmailHint(result.emailHint || "");
          setOtpMessage(result.message);
          setOtp("");
          setOtpError(null);
          setOtpOpen(true);
        }
      })
      .catch((error) => {
        setOtpError(
          extractErrorMessage(error, "Could not check this voucher.")
        );
      });
  }, [defaultCode, onCheckBalance]);

  useEffect(() => {
    if (showScanner) {
      const scanner = new Html5QrcodeScanner(
        "qr-code-reader-voucher",
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
        },
        false
      );
      scannerRef.current = scanner;

      const onScanSuccess = (decodedText: string) => {
        setCode(decodedText);
        setShowScanner(false);
        onCheckBalance(decodedText)
          .then((result) => {
            if (typeof result === "number") {
              setBalance(result);
              setRedemptionAmount(result.toFixed(2));
            } else if (typeof result === "object" && result !== null && result.requiresOtp) {
              setOtpCode(decodedText);
              setEmailHint(result.emailHint || "");
              setOtpMessage(result.message);
              setOtp("");
              setOtpError(null);
              setOtpOpen(true);
            }
          })
          .catch((error) => {
            setOtpError(
              extractErrorMessage(error, "Could not check this voucher.")
            );
          });
      };

      const onScanFailure = (error: unknown) => {
        console.warn(`Voucher scan error = ${error}`);
      };

      scanner.render(onScanSuccess, onScanFailure);
    } else {
      if (scannerRef.current) {
        scannerRef.current.clear().catch((error) => {
          console.error("Failed to clear voucher scanner.", error);
        });
        scannerRef.current = null;
      }
    }

    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear().catch((error) => {
          console.error("Failed to clear voucher scanner on unmount.", error);
        });
      }
    };
  }, [showScanner, onCheckBalance]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row w-full items-stretch sm:items-center gap-2 mt-4">
        <Input
          type="text"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setBalance(null);
            setRedemptionAmount("");
            setOtpOpen(false);
            setOtpError(null);
          }}
          placeholder={placeholder}
          className="flex-grow h-12 text-lg"
          disabled={isLoading}
        />
        <div className="flex items-center gap-2">
          <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
            <Button
              onClick={() => setShowScanner(true)}
              aria-label="Scan Voucher QR Code"
              className="h-12 w-12 p-0"
            >
              <QrCode className="h-6 w-6" />
            </Button>
          </motion.div>
          <motion.div
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="flex-grow sm:flex-grow-0"
          >
            <Button
              onClick={handleCheckBalance}
              disabled={isLoading || !code}
              className="h-12 text-lg font-semibold bg-blue-600 text-white hover:bg-blue-700 w-full"
            >
              {isLoading ? (
                <Loader className="animate-spin h-5 w-5" />
              ) : (
                "Check Balance"
              )}
            </Button>
          </motion.div>
        </div>
      </div>
      {balance !== null && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-gray-100 rounded-lg"
        >
          <p className="text-lg font-semibold">
            Balance: <span className="text-green-600">£{balance.toFixed(2)}</span>
          </p>
          <div className="flex-grow flex items-center gap-2">
            <Input
              type="number"
              placeholder="Amount to redeem"
              value={redemptionAmount}
              onChange={(e) => setRedemptionAmount(e.target.value)}
              disabled={isLoading}
              className="h-12 text-lg flex-grow"
              max={balance}
            />
            <Button
              onClick={handleApply}
              disabled={isLoading || !redemptionAmount || Number(redemptionAmount) > balance || Number(redemptionAmount) <= 0}
              className="h-12 text-lg font-semibold bg-green-600 text-white hover:bg-green-700"
            >
              {isLoading ? <Loader className="animate-spin" /> : "Apply"}
            </Button>
          </div>
        </motion.div>
      )}
      <CheckoutInstrumentOtpDialog
        open={otpOpen}
        onOpenChange={(open) => {
          setOtpOpen(open);
          if (!open) setOtpError(null);
        }}
        instrumentLabel={title === 'voucher' ? 'voucher' : title}
        emailHint={emailHint}
        message={otpMessage}
        otp={otp}
        onOtpChange={setOtp}
        error={otpError}
        isVerifying={isVerifying}
        isSending={isLoading || isResending}
        onVerify={handleVerifyOtp}
        onResend={handleResendOtp}
      />
      {showScanner && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-4 relative w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">Scan {title} QR Code</h2>
            <div id="qr-code-reader-voucher" />
            <Button
              onClick={() => setShowScanner(false)}
              className="absolute top-2 right-2 p-1 h-auto bg-transparent hover:bg-gray-200"
              aria-label="Close scanner"
            >
              <X className="h-6 w-6 text-gray-700" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
