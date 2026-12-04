import { useMutation, useQuery } from '@tanstack/react-query';
import api, { baseURL } from '@/service/api';
import {
  BusinessTakedealsOfferPage,
  PublicTakedealsFilters,
  PublicTakedealsOffer,
  PublicTakedealsOfferPage,
} from './types';

const cleanBase = () =>
  baseURL.endsWith('/') ? baseURL.slice(0, -1) : baseURL;

/** Public click-through URL: records a click, then redirects to TakeDeals. */
export function getTakedealsClickUrl(
  offerId: string,
  options?: { source?: string; placement?: string },
) {
  const params = new URLSearchParams();
  if (options?.source) params.set('source', options.source);
  if (options?.placement) params.set('placement', options.placement);
  const query = params.toString();
  return `${cleanBase()}/takedeals/offers/${offerId}/click${query ? `?${query}` : ''}`;
}

const getOffers = async (
  params: PublicTakedealsFilters,
): Promise<PublicTakedealsOfferPage> => {
  const { data } = await api.get('/takedeals/offers', { params });
  return data;
};

export const useGetPublicTakedealsOffers = (
  params: PublicTakedealsFilters = {},
  options?: { enabled?: boolean },
) =>
  useQuery({
    queryKey: ['public-takedeals-offers', params],
    queryFn: () => getOffers(params),
    enabled: options?.enabled ?? true,
  });

const getDeals = async (
  params: PublicTakedealsFilters,
): Promise<PublicTakedealsOfferPage> => {
  const { data } = await api.get('/takedeals/deals', { params });
  return data;
};

export const useGetPublicTakedealsDeals = (
  params: PublicTakedealsFilters = {},
  options?: { enabled?: boolean },
) =>
  useQuery({
    queryKey: ['public-takedeals-deals', params],
    queryFn: () => getDeals(params),
    enabled: options?.enabled ?? true,
  });

const getOffer = async (id: string): Promise<PublicTakedealsOffer> => {
  const { data } = await api.get(`/takedeals/offers/${id}`);
  return data;
};

export const useGetPublicTakedealsOffer = (id?: string) =>
  useQuery({
    queryKey: ['public-takedeals-offer', id],
    queryFn: () => getOffer(id as string),
    enabled: !!id,
  });

/**
 * Plan-only deals are never returned by /takedeals/deals. This authenticated
 * facade lets the business dashboard show only deals targeted to its plan.
 */
const getBusinessDeals = async (
  params: PublicTakedealsFilters,
): Promise<BusinessTakedealsOfferPage> => {
  const { data } = await api.get('/takedeals/business/deals', { params });
  return data;
};

export const useGetBusinessTakedealsDeals = (
  params: PublicTakedealsFilters = {},
  options?: { enabled?: boolean },
) =>
  useQuery({
    queryKey: ['business-takedeals-deals', params],
    queryFn: () => getBusinessDeals(params),
    enabled: options?.enabled ?? true,
  });

export interface BusinessTakedealsClickInput {
  id: string;
  source?: string;
  placement?: string;
}

/**
 * A plain anchor cannot authenticate with the API's Authorization header, so
 * business clicks are posted first and the returned tracked URL is opened
 * only after the click has been recorded.
 */
export const useRecordBusinessTakedealsClick = () =>
  useMutation({
    mutationFn: async ({
      id,
      source,
      placement,
    }: BusinessTakedealsClickInput): Promise<{ url: string }> => {
      const { data } = await api.post(`/takedeals/business/deals/${id}/click`, {
        source,
        placement,
      });
      return data;
    },
  });
