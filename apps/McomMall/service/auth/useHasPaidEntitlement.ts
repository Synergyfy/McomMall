'use client';

import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '@/service/store/store';
import { useGetMyMembership } from '@/service/membership/hooks';
import { useGetMyAccessPass } from '@/service/access-passes/hooks';

/**
 * True when the signed-in business already holds a paid/local/central plan or
 * access pass. Used to stop trial messaging from overriding the paid source in
 * the dashboard chrome.
 */
export function useHasPaidEntitlement(): boolean {
  const entitlement = useSelector((state: RootState) => state.auth.entitlement);
  const { data: membership } = useGetMyMembership();
  const { data: accessPass } = useGetMyAccessPass();

  return useMemo(() => {
    const accessType = entitlement?.access?.accessType;
    const planSource = entitlement?.plan?.source;
    const entitlementPaid =
      Boolean(entitlement?.access?.hasAccess) &&
      (accessType === 'PAID_MEMBERSHIP' ||
        accessType === 'DIRECT_PACKAGE' ||
        planSource === 'direct' ||
        planSource === 'membership');

    const membershipPaid = Boolean(
      membership?.isActive &&
        !membership?.isTrial &&
        membership?.accessType !== 'TRIAL_PROGRAMME' &&
        (!membership.expiresAt ||
          new Date(membership.expiresAt).getTime() > Date.now()),
    );

    const accessPassPaid = Boolean(accessPass?.hasAccess);

    return entitlementPaid || membershipPaid || accessPassPaid;
  }, [entitlement, membership, accessPass]);
}
