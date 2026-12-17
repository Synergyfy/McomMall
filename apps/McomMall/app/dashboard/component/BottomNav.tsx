'use client';

import { FC } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useDashboardAccess } from '@/components/dashboard-access/DashboardAccessProvider';
import { BusinessBottomNavView } from '@/components/dashboard-access/DashboardBottomNavs';

interface BottomNavProps {
  onMenuClick: () => void;
}

export const BottomNav: FC<BottomNavProps> = ({ onMenuClick }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { canAccessPage } = useDashboardAccess();

  return (
    <BusinessBottomNavView
      activePath={pathname}
      canAccessPage={canAccessPage}
      onNavigate={(href) => router.push(href)}
      onMore={onMenuClick}
    />
  );
};
