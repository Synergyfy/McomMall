import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/service/api';
import {
  CreateTakedealsOfferPayload,
  PagedTakedeals,
  ResolveTakedealsLinkPayload,
  ResolveTakedealsLinkResult,
  TakedealsAction,
  TakedealsClickReport,
  TakedealsCoupon,
  TakedealsCouponDetail,
  TakedealsCouponFilters,
  TakedealsMcomClick,
  TakedealsMerchant,
  TakedealsMerchantDetail,
  TakedealsMerchantFilters,
  TakedealsOffer,
  TakedealsOfferFilters,
  TakedealsOfferPreview,
  TakedealsOverview,
  TakedealsProductPerformanceReport,
  TakedealsReportSummary,
  TakedealsSyncRun,
  TakedealsSyncType,
  UpdateTakedealsOfferPayload,
} from './types';

const errorMessage = (error: any, fallback: string) =>
  error?.response?.data?.message || error?.message || fallback;

export const useGetTakedealsOverview = () =>
  useQuery({
    queryKey: ['takedeals-overview'],
    queryFn: async (): Promise<TakedealsOverview> => {
      const { data } = await api.get('/admin/takedeals/overview');
      return data;
    },
    refetchInterval: (query) =>
      query.state.data?.connection?.syncing ? 5000 : false,
  });

export const useGetTakedealsSyncRuns = () =>
  useQuery({
    queryKey: ['takedeals-sync-runs'],
    queryFn: async (): Promise<TakedealsSyncRun[]> => {
      const { data } = await api.get('/admin/takedeals/sync-runs');
      return data;
    },
  });

export const useTriggerTakedealsSync = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (type: TakedealsSyncType) => {
      const { data } = await api.post('/admin/takedeals/sync', { type });
      return data;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['takedeals-overview'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-sync-runs'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-merchants'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-coupons'] });
      toast.success(
        data?.message || 'TakeDeals sync started in the background.',
      );
    },
    onError: (error: any) =>
      toast.error(errorMessage(error, 'TakeDeals sync failed.')),
  });
};

export const useGetTakedealsMerchants = (
  filters: TakedealsMerchantFilters = {},
) =>
  useQuery({
    queryKey: ['takedeals-merchants', filters],
    queryFn: async (): Promise<PagedTakedeals<TakedealsMerchant>> => {
      const { data } = await api.get('/admin/takedeals/merchants', {
        params: filters,
      });
      return data;
    },
  });

export const useGetTakedealsMerchant = (id?: string) =>
  useQuery({
    queryKey: ['takedeals-merchant', id],
    queryFn: async (): Promise<TakedealsMerchantDetail> => {
      const { data } = await api.get(`/admin/takedeals/merchants/${id}`);
      return data;
    },
    enabled: !!id,
  });

export const useReviewTakedealsMerchant = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        status: string;
        mcomSectorId?: string;
        mcomCategoryId?: string;
        mcomSubCategoryId?: string;
        reviewNote?: string;
      };
    }) => {
      const { data } = await api.patch(
        `/admin/takedeals/merchants/${id}/review`,
        payload,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['takedeals-merchants'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-merchant'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-overview'] });
      toast.success('Merchant review saved.');
    },
    onError: (error: any) =>
      toast.error(errorMessage(error, 'Could not save merchant review.')),
  });
};

export const useGetTakedealsCoupons = (filters: TakedealsCouponFilters = {}) =>
  useQuery({
    queryKey: ['takedeals-coupons', filters],
    queryFn: async (): Promise<PagedTakedeals<TakedealsCoupon>> => {
      const { data } = await api.get('/admin/takedeals/coupons', {
        params: filters,
      });
      return data;
    },
  });

export const useGetTakedealsCoupon = (id?: string) =>
  useQuery({
    queryKey: ['takedeals-coupon', id],
    queryFn: async (): Promise<TakedealsCouponDetail> => {
      const { data } = await api.get(`/admin/takedeals/coupons/${id}`);
      return data;
    },
    enabled: !!id,
  });

export const useReviewTakedealsCoupon = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        approvalStatus?: string;
        publicationStatus?: string;
        adminDisabled?: boolean;
        reviewNote?: string;
      };
    }) => {
      const { data } = await api.patch(
        `/admin/takedeals/coupons/${id}/review`,
        payload,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['takedeals-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-coupon'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-overview'] });
      toast.success('Coupon updated.');
    },
    onError: (error: any) =>
      toast.error(errorMessage(error, 'Could not update coupon.')),
  });
};

export const useGetTakedealsOffers = (filters: TakedealsOfferFilters = {}) =>
  useQuery({
    queryKey: ['takedeals-offers', filters],
    queryFn: async (): Promise<PagedTakedeals<TakedealsOffer>> => {
      const { data } = await api.get('/admin/takedeals/offers', {
        params: filters,
      });
      return data;
    },
  });

export const useGetTakedealsOffer = (id?: string) =>
  useQuery({
    queryKey: ['takedeals-offer', id],
    queryFn: async (): Promise<TakedealsOffer> => {
      const { data } = await api.get(`/admin/takedeals/offers/${id}`);
      return data;
    },
    enabled: !!id,
  });

export const useGetTakedealsOfferPreview = (id?: string) =>
  useQuery({
    queryKey: ['takedeals-offer-preview', id],
    queryFn: async (): Promise<TakedealsOfferPreview> => {
      const { data } = await api.get(`/admin/takedeals/offers/${id}/preview`);
      return data;
    },
    enabled: !!id,
  });

/**
 * Explicit Step 2 of the affiliate journey. It never creates an offer; it only
 * asks TakeDeals for an eligible tracking URL and a subId for this placement.
 */
export const useResolveTakedealsLink = () =>
  useMutation({
    mutationFn: async (payload: ResolveTakedealsLinkPayload) => {
      const { data } = await api.post(
        '/admin/takedeals/offers/resolve-url',
        payload,
      );
      return data as ResolveTakedealsLinkResult;
    },
    onSuccess: () => toast.success('Affiliate tracking link resolved.'),
    onError: (error: any) =>
      toast.error(errorMessage(error, 'TakeDeals could not resolve this URL.')),
  });

export const useCreateTakedealsOffer = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateTakedealsOfferPayload) => {
      const { data } = await api.post('/admin/takedeals/offers', payload);
      return data as TakedealsOffer;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['takedeals-offers'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-overview'] });
      toast.success('TakeDeals offer created.');
    },
    onError: (error: any) =>
      toast.error(errorMessage(error, 'Could not create offer.')),
  });
};

export const useUpdateTakedealsOffer = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateTakedealsOfferPayload;
    }) => {
      const { data } = await api.patch(
        `/admin/takedeals/offers/${id}`,
        payload,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['takedeals-offers'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-offer'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-offer-preview'] });
      toast.success('Offer saved.');
    },
    onError: (error: any) =>
      toast.error(errorMessage(error, 'Could not save offer.')),
  });
};

const offerAction = (
  id: string,
  action: 'approve' | 'publish' | 'pause' | 'withdraw',
) => api.patch(`/admin/takedeals/offers/${id}/${action}`);

export const useTakedealsOfferAction = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      action,
    }: {
      id: string;
      action: 'approve' | 'publish' | 'pause' | 'withdraw';
    }) => {
      const { data } = await offerAction(id, action);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['takedeals-offers'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-offer'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-offer-preview'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-overview'] });
      toast.success('Offer updated.');
    },
    onError: (error: any) =>
      toast.error(errorMessage(error, 'Could not update offer.')),
  });
};

export const useRejectTakedealsOffer = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      reviewNote,
    }: {
      id: string;
      reviewNote?: string;
    }) => {
      const { data } = await api.patch(`/admin/takedeals/offers/${id}/reject`, {
        reviewNote,
      });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['takedeals-offers'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-offer'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-offer-preview'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-overview'] });
      toast.success('Offer rejected.');
    },
    onError: (error: any) =>
      toast.error(errorMessage(error, 'Could not reject offer.')),
  });
};

export const useResolveTakedealsOffer = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.post(`/admin/takedeals/offers/${id}/resolve`);
      return data as TakedealsOffer;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['takedeals-offers'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-offer'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-offer-preview'] });
      toast.success('Affiliate tracking link resolved.');
    },
    onError: (error: any) =>
      toast.error(errorMessage(error, 'Could not resolve the tracking link.')),
  });
};

export const useGetTakedealsReportSummary = (params: {
  from?: string;
  to?: string;
  merchantId?: string;
}) =>
  useQuery({
    queryKey: ['takedeals-report-summary', params],
    queryFn: async (): Promise<TakedealsReportSummary> => {
      const { data } = await api.get('/admin/takedeals/reports/summary', {
        params,
      });
      return data;
    },
  });

export const useGetTakedealsProductPerformance = (params: {
  from?: string;
  to?: string;
}) =>
  useQuery({
    queryKey: ['takedeals-product-performance', params],
    queryFn: async (): Promise<TakedealsProductPerformanceReport> => {
      const { data } = await api.get('/admin/takedeals/reports/products', {
        params,
      });
      return data;
    },
  });

export const useGetTakedealsActions = (params: {
  from?: string;
  to?: string;
  merchantId?: string;
  status?: string;
  page?: number;
  limit?: number;
}) =>
  useQuery({
    queryKey: ['takedeals-actions', params],
    queryFn: async (): Promise<PagedTakedeals<TakedealsAction>> => {
      const { data } = await api.get('/admin/takedeals/reports/actions', {
        params,
      });
      return data;
    },
  });

export const useGetTakedealsMcomClicks = (params: {
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}) =>
  useQuery({
    queryKey: ['takedeals-mcom-clicks', params],
    queryFn: async (): Promise<PagedTakedeals<TakedealsMcomClick>> => {
      const { data } = await api.get('/admin/takedeals/reports/mcom-clicks', {
        params,
      });
      return data;
    },
  });

export const useGetTakedealsClickReports = (params: {
  from?: string;
  to?: string;
  merchantId?: string;
  page?: number;
  limit?: number;
}) =>
  useQuery({
    queryKey: ['takedeals-click-reports', params],
    queryFn: async (): Promise<PagedTakedeals<TakedealsClickReport>> => {
      const { data } = await api.get(
        '/admin/takedeals/reports/takedeals-clicks',
        {
          params,
        },
      );
      return data;
    },
  });

export const useSyncTakedealsReports = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/admin/takedeals/reports/sync');
      return data;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['takedeals-report-summary'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-actions'] });
      queryClient.invalidateQueries({ queryKey: ['takedeals-click-reports'] });
      queryClient.invalidateQueries({
        queryKey: ['takedeals-product-performance'],
      });
      toast.success(
        data?.message || 'TakeDeals report sync started in the background.',
      );
    },
    onError: (error: any) =>
      toast.error(errorMessage(error, 'Could not sync TakeDeals reports.')),
  });
};
