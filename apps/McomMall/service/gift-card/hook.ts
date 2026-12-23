import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/service/api';
import {
  GiftCardTemplate,
  CreateGiftCardTemplateDto,
  InitiatePurchaseDto,
  VerifyPurchaseDto,
  InitiatePurchaseResponse,
  GiftCard,
  MyPurchase,
  GiftCardShare,
  IncomingGiftCardShare,
  GiftCardBalanceResponse,
  GiftCardCheckoutBalanceResponse,
  InitiateReloadDto,
  InitiateReloadResponse,
  VerifyReloadDto,
  GiftCardStatsDto,
  GiftCardChartDataDto,
  BulkCreateGiftCardDto,
  ImportGiftCardsDto,
  ImportGiftCardResponse,
  SummaryStatisticsDto,
  Transaction,
  AdjustBalanceDto,
  CodeRevealResponse,
  GiftCardTransactionLog,
} from './types';

// API Functions
const bulkCreateGiftCards = async (bulkCreateDto: BulkCreateGiftCardDto): Promise<GiftCard[]> => {
  const { data } = await api.post<GiftCard[]>('/merchant/gift-cards/bulk-create', bulkCreateDto);
  return data;
};

const importGiftCards = async ({ templateId, importDto }: { templateId: string, importDto: ImportGiftCardsDto }): Promise<ImportGiftCardResponse> => {
  const { data } = await api.post<ImportGiftCardResponse>(`/merchant/gift-cards/import/json?templateId=${templateId}`, importDto);
  return data;
};

const fetchGiftCardTemplates = async (): Promise<GiftCardTemplate[]> => {
  const { data } = await api.get<GiftCardTemplate[]>('/merchant/gift-cards/templates');
  return data;
};

const fetchGiftCardTemplateById = async (id: string): Promise<GiftCardTemplate> => {
  const { data } = await api.get<GiftCardTemplate>(`/merchant/gift-cards/templates/${id}`);
  return data;
};

const addGiftCardTemplate = async (templateData: CreateGiftCardTemplateDto): Promise<GiftCardTemplate> => {
  const { data } = await api.post<GiftCardTemplate>('/merchant/gift-cards/templates', templateData);
  return data;
};

const updateGiftCardTemplate = async ({ id, templateData }: { id: string, templateData: Partial<CreateGiftCardTemplateDto> }): Promise<GiftCardTemplate> => {
  const { data } = await api.put<GiftCardTemplate>(`/merchant/gift-cards/templates/${id}`, templateData);
  return data;
};

const setGiftCardTemplateActive = async ({
  id,
  isActive,
}: {
  id: string;
  isActive: boolean;
}): Promise<GiftCardTemplate> => {
  const { data } = await api.patch<GiftCardTemplate>(
    `/merchant/gift-cards/templates/${id}/status`,
    { isActive },
  );
  return data;
};

const deleteGiftCardTemplate = async (id: string): Promise<void> => {
  await api.delete(`/merchant/gift-cards/templates/${id}`);
};

const initiatePurchase = async (purchaseData: InitiatePurchaseDto): Promise<InitiatePurchaseResponse> => {
  const { data } = await api.post<InitiatePurchaseResponse>('/gift-cards/purchase', purchaseData);
  return data;
};

const verifyPurchase = async (verificationData: VerifyPurchaseDto): Promise<GiftCard> => {
  const { data } = await api.post<GiftCard>('/gift-cards/purchase/verify', verificationData);
  return data;
};

const initiateReload = async ({ code, reloadData }: { code: string, reloadData: InitiateReloadDto }): Promise<InitiateReloadResponse> => {
  const { data } = await api.post<InitiateReloadResponse>(`/gift-cards/${code}/initiate-reload`, reloadData);
  return data;
};

const verifyReload = async ({ code, verificationData }: { code: string, verificationData: VerifyReloadDto }): Promise<GiftCard> => {
  const { data } = await api.post<GiftCard>(`/gift-cards/${code}/verify-reload`, verificationData);
  return data;
};

const checkGiftCardBalance = async (code: string): Promise<GiftCardBalanceResponse> => {
  const { data } = await api.get<GiftCardBalanceResponse>(`/gift-cards/balance/${code}`);
  return data;
};

/**
 * Checkout balance check. Entitled shoppers get the balance immediately;
 * everyone else triggers an OTP to the card owner and must verify it first.
 */
const checkGiftCardCheckoutBalance = async (
  code: string,
): Promise<GiftCardCheckoutBalanceResponse> => {
  const { data } = await api.post<GiftCardCheckoutBalanceResponse>(
    '/gift-cards/checkout/balance',
    { code },
  );
  return data;
};

const verifyGiftCardCheckoutBalance = async ({
  code,
  otp,
}: {
  code: string;
  otp: string;
}): Promise<GiftCardBalanceResponse & { requiresOtp: false }> => {
  const { data } = await api.post<GiftCardBalanceResponse & { requiresOtp: false }>(
    '/gift-cards/checkout/balance/verify',
    { code, otp },
  );
  return data;
};

const getGiftCardStats = async (): Promise<GiftCardStatsDto> => {
  const { data } = await api.get<GiftCardStatsDto>('/merchant/gift-cards/stats');
  return data;
};

const getGiftCardChartData = async (): Promise<GiftCardChartDataDto> => {
  const { data } = await api.get<GiftCardChartDataDto>('/merchant/gift-cards/chart-data');
  return data;
};

const getSummaryStatistics = async (): Promise<SummaryStatisticsDto> => {
  const { data } = await api.get<SummaryStatisticsDto>('/merchant/gift-cards/summary-statistics');
  return data;
};

const getSalesAndRedemptions = async (params: { startDate: string; endDate: string }): Promise<Transaction[]> => {
  const { data } = await api.get<Transaction[]>('/merchant/gift-cards/sales-and-redemptions', { params });
  return data;
};

const adjustBalance = async ({ id, dto }: { id: string; dto: AdjustBalanceDto }): Promise<GiftCard> => {
  const { data } = await api.post<GiftCard>(`/merchant/gift-cards/${id}/adjust-balance`, dto);
  return data;
};


const fetchPublicGiftCardDetails = async (code: string): Promise<GiftCard> => {
  const { data } = await api.get<GiftCard>(`/gift-cards/details/${code}`);
  return data;
};

const requestGiftCardCodeReveal = async (id: string): Promise<CodeRevealResponse> => {
  const { data } = await api.post<CodeRevealResponse>(`/gift-cards/${id}/reveal-code`);
  return data;
};

const verifyGiftCardCodeReveal = async ({
  id,
  otp,
}: {
  id: string;
  otp: string;
}): Promise<CodeRevealResponse> => {
  const { data } = await api.post<CodeRevealResponse>(`/gift-cards/${id}/reveal-code/verify`, {
    otp,
  });
  return data;
};

const fetchGiftCardTransactions = async (id: string): Promise<GiftCardTransactionLog[]> => {
  const { data } = await api.get<GiftCardTransactionLog[]>(`/gift-cards/${id}/transactions`);
  return data;
};

export const useRequestGiftCardCodeReveal = () => {
  return useMutation<CodeRevealResponse, Error, string>({
    mutationFn: requestGiftCardCodeReveal,
  });
};

export const useVerifyGiftCardCodeReveal = () => {
  return useMutation<CodeRevealResponse, Error, { id: string; otp: string }>({
    mutationFn: verifyGiftCardCodeReveal,
  });
};

export const useGetGiftCardTransactions = (id: string, enabled: boolean = true) => {
  return useQuery<GiftCardTransactionLog[], Error>({
    queryKey: ['giftCardTransactions', id],
    queryFn: () => fetchGiftCardTransactions(id),
    enabled: !!id && enabled,
  });
};


// React Query Hooks
export const useGetGiftCardTemplates = () => {
  return useQuery<GiftCardTemplate[], Error>({
    queryKey: ['giftCardTemplates'],
    queryFn: fetchGiftCardTemplates,
  });
};

export const useGetGiftCardStats = () => {
  return useQuery<GiftCardStatsDto, Error>({
    queryKey: ['giftCardStats'],
    queryFn: getGiftCardStats,
  });
};

export const useGetSummaryStatistics = () => {
  return useQuery<SummaryStatisticsDto, Error>({
    queryKey: ['summaryStatistics'],
    queryFn: getSummaryStatistics,
  });
};

export const useGetSalesAndRedemptions = (startDate: string, endDate: string) => {
  return useQuery<Transaction[], Error>({
    queryKey: ['salesAndRedemptions', startDate, endDate],
    queryFn: () => getSalesAndRedemptions({ startDate, endDate }),
    enabled: !!startDate && !!endDate,
  });
};

export const useGetGiftCardTemplateById = (id: string, options?: { enabled?: boolean }) => {
  return useQuery<GiftCardTemplate, Error>({
    queryKey: ['giftCardTemplate', id],
    queryFn: () => fetchGiftCardTemplateById(id),
    enabled: options?.enabled !== undefined ? options.enabled : !!id,
  });
};

const fetchBusinessGiftCardTemplates = async (businessId: string): Promise<GiftCardTemplate[]> => {
  const { data } = await api.get<GiftCardTemplate[]>(`/gift-cards/templates/business/${businessId}`);
  return data;
};

export const useGetBusinessGiftCards = (businessId: string) => {
  return useQuery<GiftCardTemplate[], Error>({
    queryKey: ['businessGiftCardTemplates', businessId],
    queryFn: () => fetchBusinessGiftCardTemplates(businessId),
    enabled: !!businessId,
  });
};

export const useAddGiftCardTemplate = () => {
  const queryClient = useQueryClient();
  return useMutation<GiftCardTemplate, Error, CreateGiftCardTemplateDto>({
    mutationFn: addGiftCardTemplate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['giftCardTemplates'] });
    },
  });
};

export const useAdjustBalance = () => {
  const queryClient = useQueryClient();
  return useMutation<GiftCard, Error, { id: string; dto: AdjustBalanceDto }>({
    mutationFn: adjustBalance,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchantGiftCards'] });
      queryClient.invalidateQueries({ queryKey: ['giftCardHistory'] });
    },
  });
};

export const useBulkCreateGiftCards = () => {
  const queryClient = useQueryClient();
  return useMutation<GiftCard[], Error, BulkCreateGiftCardDto>({
    mutationFn: bulkCreateGiftCards,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchantGiftCards'] });
    },
  });
};

export const useImportGiftCards = () => {
  const queryClient = useQueryClient();
  return useMutation<ImportGiftCardResponse, Error, { templateId: string, importDto: ImportGiftCardsDto }>({
    mutationFn: importGiftCards,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchantGiftCards'] });
    },
  });
};

export const useInitiateReload = () => {
  return useMutation<InitiateReloadResponse, Error, { code: string, reloadData: InitiateReloadDto }>({
    mutationFn: initiateReload,
  });
};

export const useVerifyReload = () => {
  const queryClient = useQueryClient();
  return useMutation<GiftCard, Error, { code: string, verificationData: VerifyReloadDto }>({
    mutationFn: verifyReload,
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['giftCard', variables.code] });
      queryClient.invalidateQueries({ queryKey: ['myPurchases'] });
    },
  });
};

export const useUpdateGiftCardTemplate = () => {
  const queryClient = useQueryClient();
  return useMutation<GiftCardTemplate, Error, { id: string, templateData: Partial<CreateGiftCardTemplateDto> }>({
    mutationFn: updateGiftCardTemplate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['giftCardTemplates'] });
    },
  });
};

export const useSetGiftCardTemplateActive = () => {
  const queryClient = useQueryClient();
  return useMutation<GiftCardTemplate, Error, { id: string; isActive: boolean }>({
    mutationFn: setGiftCardTemplateActive,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['giftCardTemplates'] });
      queryClient.invalidateQueries({ queryKey: ['giftCardTemplate', variables.id] });
    },
  });
};

export const useDeleteGiftCardTemplate = () => {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: deleteGiftCardTemplate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['giftCardTemplates'] });
    },
  });
};

export const useCheckGiftCardBalance = () => {
  return useMutation<GiftCardBalanceResponse, Error, string>({
    mutationFn: checkGiftCardBalance,
  });
};

export const useCheckoutGiftCardBalance = () => {
  return useMutation<GiftCardCheckoutBalanceResponse, Error, string>({
    mutationFn: checkGiftCardCheckoutBalance,
  });
};

export const useVerifyCheckoutGiftCardBalance = () => {
  return useMutation<
    GiftCardBalanceResponse & { requiresOtp: false },
    Error,
    { code: string; otp: string }
  >({
    mutationFn: verifyGiftCardCheckoutBalance,
  });
};

const fetchMyPurchases = async (): Promise<MyPurchase[]> => {
  const { data } = await api.get<MyPurchase[]>('/gift-cards/my-purchases');
  return data;
};

const getMyPurchaseById = async (id: string): Promise<MyPurchase> => {
  const { data } = await api.get<MyPurchase>(`/gift-cards/my-purchases/${id}`);
  return data;
};

const fetchIncomingGiftCardShares = async (): Promise<IncomingGiftCardShare[]> => {
  const { data } = await api.get<IncomingGiftCardShare[]>('/gift-cards/shares/incoming');
  return data;
};

const fetchGiftCardsSharedWithMe = async (): Promise<MyPurchase[]> => {
  const { data } = await api.get<MyPurchase[]>('/gift-cards/shared-with-me');
  return data;
};

const listGiftCardShares = async (id: string): Promise<GiftCardShare[]> => {
  const { data } = await api.get<GiftCardShare[]>(`/gift-cards/${id}/shares`);
  return data;
};

const inviteGiftCardShare = async ({ id, email }: { id: string; email: string }): Promise<GiftCardShare> => {
  const { data } = await api.post<GiftCardShare>(`/gift-cards/${id}/shares`, { email });
  return data;
};

const acceptGiftCardShare = async (shareId: string) => {
  const { data } = await api.post(`/gift-cards/shares/${shareId}/accept`);
  return data;
};

const declineGiftCardShare = async (shareId: string) => {
  const { data } = await api.post(`/gift-cards/shares/${shareId}/decline`);
  return data;
};

const revokeGiftCardShare = async ({ id, shareId }: { id: string; shareId: string }) => {
  const { data } = await api.delete(`/gift-cards/${id}/shares/${shareId}`);
  return data;
};

export const useGetMyPurchaseById = (id: string, enabled: boolean = true) => {
  return useQuery<MyPurchase, Error>({
    queryKey: ['myPurchase', id],
    queryFn: () => getMyPurchaseById(id),
    enabled: !!id && enabled,
  });
};

export const useGetIncomingGiftCardShares = () => {
  return useQuery<IncomingGiftCardShare[], Error>({
    queryKey: ['incomingGiftCardShares'],
    queryFn: fetchIncomingGiftCardShares,
  });
};

export const useGetGiftCardsSharedWithMe = () => {
  return useQuery<MyPurchase[], Error>({
    queryKey: ['giftCardsSharedWithMe'],
    queryFn: fetchGiftCardsSharedWithMe,
  });
};

export const useListGiftCardShares = (id: string) => {
  return useQuery<GiftCardShare[], Error>({
    queryKey: ['giftCardShares', id],
    queryFn: () => listGiftCardShares(id),
    enabled: !!id,
  });
};

export const useInviteGiftCardShare = () => {
  const queryClient = useQueryClient();
  return useMutation<GiftCardShare, Error, { id: string; email: string }>({
    mutationFn: inviteGiftCardShare,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['giftCardShares', variables.id] });
      queryClient.invalidateQueries({ queryKey: ['myPurchase', variables.id] });
      queryClient.invalidateQueries({ queryKey: ['myPurchases'] });
    },
  });
};

export const useAcceptGiftCardShare = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: acceptGiftCardShare,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incomingGiftCardShares'] });
      queryClient.invalidateQueries({ queryKey: ['giftCardsSharedWithMe'] });
      queryClient.invalidateQueries({ queryKey: ['myPurchases'] });
    },
  });
};

export const useDeclineGiftCardShare = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: declineGiftCardShare,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incomingGiftCardShares'] });
    },
  });
};

export const useRevokeGiftCardShare = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: revokeGiftCardShare,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['giftCardShares', variables.id] });
      queryClient.invalidateQueries({ queryKey: ['myPurchase', variables.id] });
    },
  });
};

export const useGetMyPurchases = () => {
  return useQuery<MyPurchase[], Error>({
    queryKey: ['myPurchases'],
    queryFn: fetchMyPurchases,
  });
};

export const useInitiatePurchase = () => {
  return useMutation<InitiatePurchaseResponse, Error, InitiatePurchaseDto>({
    mutationFn: initiatePurchase,
  });
};

export const useVerifyPurchase = () => {
  const queryClient = useQueryClient();
  return useMutation<GiftCard, Error, VerifyPurchaseDto>({
    mutationFn: verifyPurchase,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['giftCards'] });
    },
  });
};

export const useGetPublicGiftCardDetails = (code: string, options?: { enabled?: boolean }) => {
  return useQuery<GiftCard, Error>({
    queryKey: ['publicGiftCardDetails', code],
    queryFn: () => fetchPublicGiftCardDetails(code),
    enabled: options?.enabled !== undefined ? options.enabled : !!code,
  });
};

export const useGetPublicGiftCardTemplateDetails = (id: string, options?: { enabled?: boolean }) => {
  return useQuery<GiftCardTemplate, Error>({
    queryKey: ['publicGiftCardTemplateDetails', id],
    queryFn: () => api.get<GiftCardTemplate>(`/gift-cards/templates/details/${id}`).then(res => res.data),
    enabled: options?.enabled !== undefined ? options.enabled : !!id,
  });
};