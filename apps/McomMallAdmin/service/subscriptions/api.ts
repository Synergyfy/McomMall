import api from '@/service/api';
import {
  AdminSubscriptionListResponse,
  GetAdminSubscriptionsParams,
} from './types';

export async function getAdminSubscriptions(
  params: GetAdminSubscriptionsParams,
): Promise<AdminSubscriptionListResponse> {
  const { data } = await api.get<AdminSubscriptionListResponse>(
    '/membership/admin/subscriptions',
    { params },
  );
  return data;
}
