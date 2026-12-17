'use client';

import { FC } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { BusinessBottomNavView } from '@/components/dashboard-access/DashboardBottomNavs';

interface BottomNavProps {
  onMenuClick: () => void;
}

export const BottomNav: FC<BottomNavProps> = ({ onMenuClick }) => {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <BusinessBottomNavView
      activePath={pathname}
      onNavigate={(href) => router.push(href)}
      onMore={onMenuClick}
    />
  );
};
