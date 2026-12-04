import api from '../api';
import {
  AccessPassGrantListResponse,
  AccessPassPlan,
  AccessPassSource,
  AccessPassStats,
  CreateAccessPassPlanInput,
  GetAccessPassGrantsParams,
  UpdateAccessPassPlanInput,
} from './types';

export const getAccessPassPlans = async (): Promise<AccessPassPlan[]> => {
  const { data } = await api.get<AccessPassPlan[]>(
    '/access-passes/admin/plans',
  );
  return data;
};

export const createAccessPassPlan = async (
  input: CreateAccessPassPlanInput,
): Promise<AccessPassPlan> => {
  const { data } = await api.post<AccessPassPlan>(
    '/access-passes/admin/plans',
    input,
  );
  return data;
};

export const updateAccessPassPlan = async (
  id: string,
  input: UpdateAccessPassPlanInput,
): Promise<AccessPassPlan> => {
  const { data } = await api.patch<AccessPassPlan>(
    `/access-passes/admin/plans/${id}`,
    input,
  );
  return data;
};

export const deactivateAccessPassPlan = async (
  id: string,
): Promise<AccessPassPlan> => {
  const { data } = await api.delete<AccessPassPlan>(
    `/access-passes/admin/plans/${id}`,
  );
  return data;
};

export const getAccessPassGrants = async (
  params: GetAccessPassGrantsParams,
): Promise<AccessPassGrantListResponse> => {
  const { data } = await api.get<AccessPassGrantListResponse>(
    '/access-passes/admin/grants',
    { params },
  );
  return data;
};

export const getAccessPassStats = async (
  source?: AccessPassSource,
): Promise<AccessPassStats> => {
  const { data } = await api.get<AccessPassStats>('/access-passes/admin/stats', {
    params: source ? { source } : undefined,
  });
  return data;
};
