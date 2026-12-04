import api from '../api';
import {
  AccessPassPlan,
  CreateAccessPassPlanInput,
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
