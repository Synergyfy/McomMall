import api from '../api';
import {
  AccessPassCodeItem,
  AccessPassMe,
  AccessPassPlan,
  ConfirmPurchaseInput,
  ConfirmPurchaseResult,
  InitiatePurchaseInput,
  InitiatePurchaseResult,
  RedeemCodeResult,
} from './types';

export const getAccessPassPlans = async (
  mode: 'purchase' | 'code' | 'all' = 'purchase',
): Promise<AccessPassPlan[]> => {
  const { data } = await api.get<AccessPassPlan[]>('/access-passes/plans', {
    params: { mode },
  });
  return data;
};

export const getMyAccessPass = async (): Promise<AccessPassMe> => {
  const { data } = await api.get<AccessPassMe>('/access-passes/me');
  return data;
};

export const getMyAccessPassCodes = async (): Promise<AccessPassCodeItem[]> => {
  const { data } = await api.get<{ codes: AccessPassCodeItem[] }>(
    '/access-passes/codes/mine',
  );
  return data.codes;
};

export const redeemAccessPassCode = async (
  code: string,
): Promise<RedeemCodeResult> => {
  const { data } = await api.post<RedeemCodeResult>('/access-passes/redeem', {
    code,
  });
  return data;
};

export const initiateAccessPassPurchase = async (
  input: InitiatePurchaseInput,
): Promise<InitiatePurchaseResult> => {
  const { data } = await api.post<InitiatePurchaseResult>(
    '/access-passes/purchase/initiate',
    input,
  );
  return data;
};

export const confirmAccessPassPurchase = async (
  input: ConfirmPurchaseInput,
): Promise<ConfirmPurchaseResult> => {
  const { data } = await api.post<ConfirmPurchaseResult>(
    '/access-passes/purchase/confirm',
    input,
  );
  return data;
};

/** Extract the clearest message from a Nest/axios error. */
export function getAccessPassErrorMessage(error: unknown): string {
  const err = error as {
    response?: { data?: any };
    message?: string;
  };
  const data = err?.response?.data;
  const message = data?.message ?? data?.error ?? err?.message;
  if (Array.isArray(message)) return message.join(', ');
  if (typeof message === 'string' && message.trim()) return message;
  return 'Something went wrong. Please try again.';
}
