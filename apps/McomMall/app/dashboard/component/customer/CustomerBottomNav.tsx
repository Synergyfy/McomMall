'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useDashboardAccess } from '@/components/dashboard-access/DashboardAccessProvider';
import { CustomerBottomNavView } from '@/components/dashboard-access/DashboardBottomNavs';

export const CustomerBottomNav: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { canAccessPage } = useDashboardAccess();

  return (
    <CustomerBottomNavView
      activePath={pathname}
      canAccessPage={canAccessPage}
      onNavigate={(href) => router.push(href)}
    />
  );
};

export default CustomerBottomNav;
