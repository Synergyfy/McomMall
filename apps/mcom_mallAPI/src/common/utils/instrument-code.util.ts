/**
 * Gift card / voucher codes are secrets. The API never returns the full code
 * on history endpoints; callers receive a masked representation and must
 * explicitly reveal it through the OTP-protected reveal endpoints.
 */
export const CODE_MASK = '***********';

export function maskInstrumentCode(code?: string | null): string {
  const value = String(code ?? '').trim();
  if (!value) return '';

  // Show the first and last portion only, keeping the middle hidden.
  const visible = value.length >= 12 ? 4 : Math.max(1, Math.floor(value.length / 4));
  return `${value.slice(0, visible)}${CODE_MASK}${value.slice(-visible)}`;
}

export function maskEmail(email?: string | null): string {
  const value = String(email ?? '').trim();
  if (!value) return '';
  const [local, domain] = value.split('@');
  if (!domain) return `${value.slice(0, 2)}${CODE_MASK}`;
  const visibleLocal = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visibleLocal}${CODE_MASK}@${domain}`;
}

/**
 * Replace the code on an instrument response with its masked form and expose
 * the metadata the client needs to render the reveal control.
 */
export function maskInstrumentForResponse<
  T extends {
    code?: string | null;
    currentBalance?: unknown;
    balance?: unknown;
    status?: string | null;
  },
>(entity: T): T & {
  code: string;
  maskedCode: string;
  codeMasked: true;
  hasBalance: boolean;
} {
  const rawCode = String(entity?.code ?? '');
  const maskedCode = maskInstrumentCode(rawCode);

  const balanceValue =
    entity?.currentBalance !== undefined && entity?.currentBalance !== null
      ? Number(entity.currentBalance)
      : entity?.balance !== undefined && entity?.balance !== null
        ? Number(entity.balance)
        : 0;
  const status = String(entity?.status ?? '').toLowerCase();
  const hasBalance =
    Number.isFinite(balanceValue) &&
    balanceValue > 0 &&
    !['redeemed', 'expired', 'disabled'].includes(status);

  return {
    ...entity,
    code: maskedCode,
    maskedCode,
    codeMasked: true,
    hasBalance,
  };
}
