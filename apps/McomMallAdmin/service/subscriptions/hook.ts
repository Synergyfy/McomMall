import { useQuery } from '@tanstack/react-query';
import { getAdminSubscriptions } from './api';
import { GetAdminSubscriptionsParams } from './types';

export const useGetAdminSubscriptions = (
  params: GetAdminSubscriptionsParams,
) =>
  useQuery({
    queryKey: ['admin-subscriptions', params],
    queryFn: () => getAdminSubscriptions(params),
  });
