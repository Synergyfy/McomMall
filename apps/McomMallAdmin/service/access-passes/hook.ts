import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  createAccessPassPlan,
  deactivateAccessPassPlan,
  getAccessPassGrants,
  getAccessPassPlans,
  getAccessPassStats,
  updateAccessPassPlan,
} from './api';
import {
  AccessPassSource,
  CreateAccessPassPlanInput,
  GetAccessPassGrantsParams,
  UpdateAccessPassPlanInput,
} from './types';

export const ACCESS_PASS_PLANS_KEY = ['admin-access-pass-plans'];

export const useGetAccessPassPlans = () => {
  return useQuery({
    queryKey: ACCESS_PASS_PLANS_KEY,
    queryFn: getAccessPassPlans,
  });
};

export const useGetAccessPassGrants = (
  params: GetAccessPassGrantsParams,
) => {
  return useQuery({
    queryKey: ['admin-access-pass-grants', params],
    queryFn: () => getAccessPassGrants(params),
  });
};

export const useGetAccessPassStats = (source?: AccessPassSource) => {
  return useQuery({
    queryKey: ['admin-access-pass-stats', source ?? 'all'],
    queryFn: () => getAccessPassStats(source),
  });
};

export const useCreateAccessPassPlan = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAccessPassPlanInput) =>
      createAccessPassPlan(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ACCESS_PASS_PLANS_KEY });
      toast.success('Access pass created');
    },
    onError: (error: any) => {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          'Failed to create access pass',
      );
    },
  });
};

export const useUpdateAccessPassPlan = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: UpdateAccessPassPlanInput;
    }) => updateAccessPassPlan(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ACCESS_PASS_PLANS_KEY });
      toast.success('Access pass updated');
    },
    onError: (error: any) => {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          'Failed to update access pass',
      );
    },
  });
};

export const useDeactivateAccessPassPlan = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deactivateAccessPassPlan(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ACCESS_PASS_PLANS_KEY });
      toast.success('Access pass deactivated');
    },
    onError: (error: any) => {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          'Failed to deactivate access pass',
      );
    },
  });
};
