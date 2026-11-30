import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  confirmAccessPassPurchase,
  getAccessPassPlans,
  getMyAccessPass,
  getMyAccessPassCodes,
  initiateAccessPassPurchase,
  redeemAccessPassCode,
} from './api';

export const ACCESS_PASS_ME_KEY = ['access-pass-me'];
export const ACCESS_PASS_PLANS_KEY = ['access-pass-plans'];
export const ACCESS_PASS_CODES_KEY = ['access-pass-codes'];

export const useGetAccessPassPlans = (
  mode: 'purchase' | 'code' | 'all' = 'purchase',
) => {
  return useQuery({
    queryKey: [...ACCESS_PASS_PLANS_KEY, mode],
    queryFn: () => getAccessPassPlans(mode),
  });
};

export const useGetMyAccessPass = () => {
  return useQuery({
    queryKey: ACCESS_PASS_ME_KEY,
    queryFn: getMyAccessPass,
  });
};

export const useGetMyAccessPassCodes = () => {
  return useQuery({
    queryKey: ACCESS_PASS_CODES_KEY,
    queryFn: getMyAccessPassCodes,
  });
};

export const useRedeemAccessPassCode = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => redeemAccessPassCode(code),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ACCESS_PASS_ME_KEY });
      queryClient.invalidateQueries({ queryKey: ACCESS_PASS_PLANS_KEY });
      queryClient.invalidateQueries({ queryKey: ACCESS_PASS_CODES_KEY });
    },
  });
};

export const useInitiateAccessPassPurchase = () => {
  return useMutation({
    mutationFn: initiateAccessPassPurchase,
  });
};

export const useConfirmAccessPassPurchase = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: confirmAccessPassPurchase,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ACCESS_PASS_ME_KEY });
      queryClient.invalidateQueries({ queryKey: ACCESS_PASS_PLANS_KEY });
      queryClient.invalidateQueries({ queryKey: ACCESS_PASS_CODES_KEY });
    },
  });
};
