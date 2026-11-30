import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/service/api';
import { toast } from 'sonner';
import {
  AdminPromotionOffer,
  AdminPromotionOfferPage,
  AdminPromotionOfferStats,
  CreatePromotionOfferPayload,
  PromotionOfferFilters,
} from './types';

const getStats = async (): Promise<AdminPromotionOfferStats> => {
  const { data } = await api.get('/admin/promotional-offers/stats');
  return data;
};

export const useGetPromotionOfferStats = () =>
  useQuery({
    queryKey: ['admin-promotion-offer-stats'],
    queryFn: getStats,
  });

const getOffers = async (
  filters: PromotionOfferFilters,
): Promise<AdminPromotionOfferPage> => {
  const { data } = await api.get('/admin/promotional-offers', {
    params: filters,
  });
  return data;
};

export const useGetPromotionOffers = (
  filters: PromotionOfferFilters = {},
) =>
  useQuery({
    queryKey: ['admin-promotion-offers', filters],
    queryFn: () => getOffers(filters),
  });

/** Alias kept for the promotional campaign builder. */
export const useGetPromotionalOffers = useGetPromotionOffers;

const getOffer = async (id: string): Promise<AdminPromotionOffer> => {
  const { data } = await api.get(`/admin/promotional-offers/${id}`);
  return data;
};

export const useGetPromotionOffer = (id?: string) =>
  useQuery({
    queryKey: ['admin-promotion-offer', id],
    queryFn: () => getOffer(id as string),
    enabled: !!id,
  });

const createOffer = async (
  payload: CreatePromotionOfferPayload,
): Promise<AdminPromotionOffer> => {
  const { data } = await api.post('/admin/promotional-offers', payload);
  return data;
};

export const useCreatePromotionOffer = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createOffer,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['admin-promotion-offers'],
      });
      queryClient.invalidateQueries({
        queryKey: ['admin-promotion-offer-stats'],
      });
      toast.success('Promotion saved.');
    },
    onError: (error: any) =>
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          'Could not save the promotion.',
      ),
  });
};

const updateOffer = async ({
  id,
  payload,
}: {
  id: string;
  payload: Partial<CreatePromotionOfferPayload>;
}): Promise<AdminPromotionOffer> => {
  const { data } = await api.patch(
    `/admin/promotional-offers/${id}`,
    payload,
  );
  return data;
};

export const useUpdatePromotionOffer = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateOffer,
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ['admin-promotion-offers'],
      });
      queryClient.invalidateQueries({
        queryKey: ['admin-promotion-offer', data.id],
      });
      queryClient.invalidateQueries({
        queryKey: ['admin-promotion-offer-stats'],
      });
      toast.success('Promotion updated.');
    },
    onError: (error: any) =>
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          'Could not update the promotion.',
      ),
  });
};

const deleteOffer = async (id: string) => {
  const { data } = await api.delete(`/admin/promotional-offers/${id}`);
  return data;
};

export const useDeletePromotionOffer = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteOffer,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['admin-promotion-offers'],
      });
      queryClient.invalidateQueries({
        queryKey: ['admin-promotion-offer-stats'],
      });
      toast.success('Promotion archived.');
    },
    onError: (error: any) =>
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          'Could not archive the promotion.',
      ),
  });
};
