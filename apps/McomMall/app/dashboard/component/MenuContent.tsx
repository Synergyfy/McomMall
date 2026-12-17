'use client';

import { useRouter, usePathname } from 'next/navigation';
import { useLogout } from '@/service/auth/hook';
import { useDashboardAccess } from '@/components/dashboard-access/DashboardAccessProvider';
import { DashboardSidebarNav } from '@/components/dashboard-access/DashboardSidebarNav';

interface MenuContentProps {
  onLinkClick?: () => void;
  isCollapsed?: boolean;
}

export const MenuContent = ({ onLinkClick, isCollapsed }: MenuContentProps) => {
  const { navigation } = useDashboardAccess();
  const router = useRouter();
  const pathname = usePathname();
  const logout = useLogout();

  const handleLogout = () => {
    logout();
    router.push('/signin');
    if (onLinkClick) onLinkClick();
  };

  return (
    <DashboardSidebarNav
      navigation={navigation}
      activePath={pathname}
      isCollapsed={isCollapsed}
      onNavigate={(href) => {
        router.push(href);
        if (onLinkClick) onLinkClick();
      }}
      onLogout={handleLogout}
    />
  );
};
