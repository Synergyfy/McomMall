import { useQuery } from '@tanstack/react-query';
import api from '../api';
import { CapabilityUsageResponse } from './types';

export const useGetPublicGiftCardTemplates = (limit = 10) => {
  const fetcher = async () => {
    const response = await api.get('gift-cards/templates/public', {
      params: { limit, page: 1 },
    });
    return response.data;
  };

  return useQuery({
    queryFn: fetcher,
    queryKey: ['GET_PUBLIC_GIFT_CARD_TEMPLATES', limit],
  });
};

export const useGetPublicCouponProducts = (limit = 10) => {
  const fetcher = async () => {
    const response = await api.get('coupons/products/public', {
      params: { limit, page: 1 },
    });
    return response.data;
  };

  return useQuery({
    queryFn: fetcher,
    queryKey: ['GET_PUBLIC_COUPON_PRODUCTS', limit],
  });
};

export const useGetPublicVoucherProducts = (limit = 10) => {
  const fetcher = async () => {
    const response = await api.get('vouchers/products/public', {
      params: { limit, page: 1 },
    });
    return response.data;
  };

  return useQuery({
    queryFn: fetcher,
    queryKey: ['GET_PUBLIC_VOUCHER_PRODUCTS', limit],
  });
};

export const useGetCapabilityUsage = () => {
  const fetcher = async (): Promise<CapabilityUsageResponse> => {
    const response = await api.get<CapabilityUsageResponse>('capability/usage');
    return response.data;
  };

  return useQuery({
    queryFn: fetcher,
    queryKey: ['GET_CAPABILITY_USAGE'],
    staleTime: 30_000,
  });
};

/**
 * Hook to fetch the effective capability configuration for the account.
 */
export const useGetCapabilityEffectiveConfig = () => {
  const fetcher = async () => {
    const response = await api.get('capability/effective-config');
    return response.data;
  };

  return useQuery({
    queryFn: fetcher,
    queryKey: ['GET_CAPABILITY_CONFIG'],
  });
};
