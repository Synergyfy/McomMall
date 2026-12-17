'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CustomerBottomNavView } from '@/components/dashboard-access/DashboardBottomNavs';

export const CustomerBottomNav: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <CustomerBottomNavView
      activePath={pathname}
      onNavigate={(href) => router.push(href)}
    />
  );
};

export default CustomerBottomNav;
