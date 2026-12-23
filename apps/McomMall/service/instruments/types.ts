export interface CheckoutInstrumentOtpChallenge {
  requiresOtp: true;
  emailHint: string;
  expiresInSeconds?: number;
  message?: string;
}

export type CheckoutInstrumentBalanceResult<TOwned> =
  | (TOwned & { requiresOtp: false })
  | CheckoutInstrumentOtpChallenge;
