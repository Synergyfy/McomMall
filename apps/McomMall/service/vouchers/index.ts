import api from '../api';
import {
  CreateVoucherProductDto,
  VoucherProduct,
  Voucher,
  VoucherShare,
  IncomingVoucherShare,
  InitiateReloadDto,
  VerifyReloadDto,
  UpdateVoucherProductDto,
  InitiateVoucherPurchaseDto,
  VerifyVoucherPurchaseDto,
  RedeemVoucherDto,
  VoucherCodeRevealResponse,
  VoucherTransactionLog,
} from './types';

export const getVoucherProducts = async (): Promise<VoucherProduct[]> => {
  const { data } = await api.get<any>('/business/vouchers/products');
  return data.data || data;
};

export const getVoucherProduct = async (id: string): Promise<VoucherProduct> => {
  const { data } = await api.get<any>(`/business/vouchers/products/${id}`);
  return data.data || data;
};

export const addVoucherProduct = async (
  newProduct: CreateVoucherProductDto
): Promise<VoucherProduct> => {
  const { data } = await api.post<any>(
    '/business/vouchers/products',
    newProduct
  );
  return data.data || data;
};

export const editVoucherProduct = async (
  id: string,
  updatedProduct: UpdateVoucherProductDto
): Promise<VoucherProduct> => {
  const { data } = await api.patch<VoucherProduct>(
    `/business/vouchers/products/${id}`,
    updatedProduct
  );
  return data;
};

export const deleteVoucherProduct = async (id: string): Promise<void> => {
  await api.delete(`/business/vouchers/products/${id}`);
};

export const setVoucherProductActive = async ({
  id,
  isEnabled,
}: {
  id: string;
  isEnabled: boolean;
}): Promise<VoucherProduct> => {
  const { data } = await api.patch<VoucherProduct>(
    `/business/vouchers/products/${id}/status`,
    { status: isEnabled ? 'active' : 'inactive' },
  );
  return data;
};

export const getMyVouchers = async (): Promise<Voucher[]> => {
  const { data } = await api.get<Voucher[]>('/vouchers/my-vouchers');
  return data;
};

export const getMyVoucherById = async (id: string): Promise<Voucher> => {
  const { data } = await api.get<Voucher>(`/vouchers/my-vouchers/${id}`);
  return data;
};

export const requestVoucherCodeReveal = async (
  id: string,
): Promise<VoucherCodeRevealResponse> => {
  const { data } = await api.post<VoucherCodeRevealResponse>(
    `/vouchers/${id}/reveal-code`,
  );
  return data;
};

export const verifyVoucherCodeReveal = async ({
  id,
  otp,
}: {
  id: string;
  otp: string;
}): Promise<VoucherCodeRevealResponse> => {
  const { data } = await api.post<VoucherCodeRevealResponse>(
    `/vouchers/${id}/reveal-code/verify`,
    { otp },
  );
  return data;
};

export const getVoucherTransactions = async (
  id: string,
): Promise<VoucherTransactionLog[]> => {
  const { data } = await api.get<VoucherTransactionLog[]>(
    `/vouchers/${id}/transactions`,
  );
  return data;
};

export const getIncomingVoucherShares = async (): Promise<IncomingVoucherShare[]> => {
  const { data } = await api.get<IncomingVoucherShare[]>('/vouchers/shares/incoming');
  return data;
};

export const getVouchersSharedWithMe = async (): Promise<Voucher[]> => {
  const { data } = await api.get<Voucher[]>('/vouchers/shared-with-me');
  return data;
};

export const listVoucherShares = async (id: string): Promise<VoucherShare[]> => {
  const { data } = await api.get<VoucherShare[]>(`/vouchers/${id}/shares`);
  return data;
};

export const inviteVoucherShare = async ({ id, email }: { id: string; email: string }): Promise<VoucherShare> => {
  const { data } = await api.post<VoucherShare>(`/vouchers/${id}/shares`, { email });
  return data;
};

export const acceptVoucherShare = async (shareId: string) => {
  const { data } = await api.post(`/vouchers/shares/${shareId}/accept`);
  return data;
};

export const declineVoucherShare = async (shareId: string) => {
  const { data } = await api.post(`/vouchers/shares/${shareId}/decline`);
  return data;
};

export const revokeVoucherShare = async ({ id, shareId }: { id: string; shareId: string }) => {
  const { data } = await api.delete(`/vouchers/${id}/shares/${shareId}`);
  return data;
};

export const initiateVoucherReload = async (
  code: string,
  reloadDto: InitiateReloadDto
): Promise<any> => {
  const { data } = await api.post(
    `/vouchers/${code}/initiate-reload`,
    reloadDto
  );
  return data;
};

export const verifyVoucherReload = async (
  code: string,
  verifyDto: VerifyReloadDto
): Promise<any> => {
  const { data } = await api.post(`/vouchers/${code}/verify-reload`, verifyDto);
  return data;
};

export const initiateVoucherPurchase = async (
  purchaseDto: InitiateVoucherPurchaseDto
): Promise<any> => {
  const { data } = await api.post(
    '/vouchers/initiate-purchase',
    purchaseDto
  );
  return data;
};

export const verifyVoucherPurchase = async (
  verifyDto: VerifyVoucherPurchaseDto
): Promise<any> => {
  const { data } = await api.post('/vouchers/verify-purchase', verifyDto);
  return data;
};

export const getBusinessVoucherProducts = async (
  businessId: string
): Promise<VoucherProduct[]> => {
  const { data } = await api.get<VoucherProduct[]>(
    `/vouchers/products/business/${businessId}`
  );
  return data;
};

export const redeemVoucherManual = async (
  redeemDto: RedeemVoucherDto
): Promise<Voucher> => {
  const { data } = await api.post<Voucher>('/business/vouchers/redeem/manual', redeemDto);
  return data;
};

export const getSoldVouchers = async (): Promise<Voucher[]> => {
  const { data } = await api.get<any>('/business/vouchers/sold');
  if (data && Array.isArray(data.data)) {
    return data.data;
  }
  return Array.isArray(data) ? data : [];
};