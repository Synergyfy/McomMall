'use client';

import {
  createContext,
  ReactNode,
  useContext,
  useMemo,
} from 'react';
import { useGetCapabilityUsage } from '@/service/system/hook';
import {
  CapabilityResourceKey,
  CapabilityUsageResponse,
  QuotaUsage,
} from '@/service/system/types';

interface CapabilityContextValue {
  data?: CapabilityUsageResponse;
  isLoading: boolean;
  refetch: () => void;
}

const CapabilityContext = createContext<CapabilityContextValue | null>(null);

export function CapabilityProvider({ children }: { children: ReactNode }) {
  const query = useGetCapabilityUsage();

  const value = useMemo<CapabilityContextValue>(
    () => ({
      data: query.data,
      isLoading: query.isLoading,
      refetch: () => {
        void query.refetch();
      },
    }),
    [query.data, query.isLoading, query.refetch],
  );

  return (
    <CapabilityContext.Provider value={value}>
      {children}
    </CapabilityContext.Provider>
  );
}

export function useCapabilityContext(): CapabilityContextValue {
  return (
    useContext(CapabilityContext) ?? {
      data: undefined,
      isLoading: false,
      refetch: () => undefined,
    }
  );
}

export interface CapabilityState extends QuotaUsage {
  key: CapabilityResourceKey;
  isLoading: boolean;
}

/**
 * Reads one resource from the usage response. Until the first response arrives
 * we treat the resource as allowed so the navigation does not flicker.
 */
export function useCapability(key: CapabilityResourceKey): CapabilityState {
  const { data, isLoading } = useCapabilityContext();
  const usage = data?.resources?.[key];
  const noActivePlan = data?.hasAccess === false;

  return {
    key,
    allowed: noActivePlan ? false : (usage?.allowed ?? true),
    used: usage?.used ?? 0,
    locked: usage?.locked ?? 0,
    total: usage?.total ?? 0,
    limit: usage?.limit ?? 0,
    remaining: usage?.remaining ?? 0,
    unlimited: usage?.unlimited ?? false,
    canCreate: noActivePlan ? false : (usage?.canCreate ?? true),
    isLoading,
  };
}

export function useHasActivePlan(): boolean {
  const { data } = useCapabilityContext();
  return data?.hasAccess ?? true;
}

export function formatQuotaLimit(
  limit: number,
  unlimited?: boolean,
): string {
  if (unlimited || limit === -1) return 'Unlimited';
  return String(limit);
}

export function quotaPercent(used: number, limit: number): number {
  if (limit === -1 || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}
