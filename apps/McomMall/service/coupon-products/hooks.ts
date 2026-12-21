import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/service/api';
import { CouponProduct, CreateCouponProductDto, UpdateCouponProductDto, CouponStats, CouponChartData, CouponTransaction } from './types';

export const useGetCouponProducts = () => {
  return useQuery<CouponProduct[]>({
    queryKey: ['coupon-products'],
    queryFn: () => api.get('/business/coupon-products').then(res => res.data),
  });
};

export const useGetCouponProductsByBusiness = (businessId: string) => {
  return useQuery({
    queryKey: ['couponProducts', businessId],
    queryFn: () => api.get(`/business/coupon-products?businessId=${businessId}`),
    enabled: !!businessId,
  });
};

export const useGetCouponProduct = (id: string) => {
  return useQuery({
    queryKey: ['couponProduct', id],
    queryFn: () => api.get(`/business/coupon-products/${id}`),
    enabled: !!id,
  });
};

export const useCreateCouponProduct = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateCouponProductDto) => {
      return api.post('/business/coupon-products', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['coupon-products'] });
    },
  });
};

export const useInitiateCouponPurchase = () => {
  return useMutation({
    mutationFn: (data: {
      couponProductId: string;
      amount: number;
      paymentMethod: 'stripe' | 'paypal' | 'mcom_wallet';
      returnUrl?: string;
      cancelUrl?: string;
    }) => {
      return api.post('/coupons/initiate-purchase', data);
    },
  });
};

export const useVerifyCouponPurchase = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { purchaseDetails: any; paymentProvider: 'stripe' | 'paypal' | 'mcom_wallet'; transactionId: string }) => {
      return api.post('/coupons/verify-purchase', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-coupons'] });
    },
  });
};

export const useGetPublicCouponProductsByBusiness = (businessId: string) => {
  return useQuery<CouponProduct[]>({
    queryKey: ['public-coupon-products', businessId],
    queryFn: () => api.get(`/coupons/products/business/${businessId}`).then(res => res.data),
    enabled: !!businessId,
  });
};

export const useEditCouponProduct = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateCouponProductDto) => {
      return api.patch(`/business/coupon-products/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['coupon-products'] });
      queryClient.invalidateQueries({ queryKey: ['couponProduct', id] });
    },
  });
};

export const useSetCouponProductActive = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      isEnabled,
    }: {
      id: string;
      isEnabled: boolean;
    }) => api.patch(`/business/coupon-products/${id}`, { isEnabled }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['coupon-products'] });
      queryClient.invalidateQueries({ queryKey: ['couponProduct', variables.id] });
    },
  });
};

export const useDeleteCouponProduct = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => {
      return api.delete(`/business/coupon-products/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['coupon-products'] });
    },
  });
};

export const useGetCouponStats = () => {
  return useQuery<CouponStats>({
    queryKey: ['coupon-stats'],
    queryFn: () => api.get('/business/coupons/stats').then(res => res.data),
  });
};

export const useGetCouponChartData = () => {
  return useQuery<CouponChartData>({
    queryKey: ['coupon-chart-data'],
    queryFn: () => api.get('/business/coupons/chart-data').then(res => res.data),
  });
};

export const useGetCouponTransactions = (startDate: string, endDate: string) => {
  return useQuery<CouponTransaction[]>({
    queryKey: ['coupon-transactions', startDate, endDate],
    queryFn: () => api.get('/business/coupons/sales-and-redemptions', {
      params: { startDate, endDate }
    }).then(res => res.data),
    enabled: !!startDate && !!endDate,
  });
};

export const useGetPublicCouponDetails = (code: string, options?: { enabled?: boolean }) => {
  return useQuery({
    queryKey: ['publicCouponDetails', code],
    queryFn: () => api.get(`/coupons/detail/${code}`).then(res => res.data),
    enabled: options?.enabled !== undefined ? options.enabled : !!code,
  });
};

export const useGetPublicCouponProductDetails = (id: string, options?: { enabled?: boolean }) => {
  return useQuery({
    queryKey: ['publicCouponProductDetails', id],
    queryFn: () => api.get(`/coupons/products/detail/${id}`).then(res => res.data),
    enabled: options?.enabled !== undefined ? options.enabled : !!id,
  });
};
