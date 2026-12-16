'use client';

import { useState, useEffect } from 'react';
import Link from 'next/navigation';
import { useSelector } from 'react-redux';
import { useRouter, usePathname } from 'next/navigation';
import { Plus, Minus, ChevronDown, LogOut, Lock } from 'lucide-react';
import { RootState } from '@/service/store/store';
import { useLogout } from '@/service/auth/hook';
import { useCapabilityContext } from '@/components/capability/CapabilityProvider';
import {
  mainMenuItems,
  listingMenuItems,
  productMenuItems,
  serviceMenuItems,
  accountMenuItems,
  pluginMenuItems,
  historyMenuItems,
  MenuItem,
} from '@/lib/menu-items';

interface MenuContentProps {
  onLinkClick?: () => void;
  isCollapsed?: boolean;
}

export const MenuContent = ({ onLinkClick, isCollapsed }: MenuContentProps) => {
  const { userRole } = useSelector((state: RootState) => state.auth);
  const router = useRouter();
  const pathname = usePathname();
  const logout = useLogout();
  const capabilityContext = useCapabilityContext();
  const customerHiddenRoutes = new Set([
    '/dashboard/messages',
  ]);
  const visibleMainMenuItems =
    String(userRole).toLowerCase() === 'customer'
      ? mainMenuItems.filter((item) => !customerHiddenRoutes.has(item.href))
      : mainMenuItems;
  const [openSubMenus, setOpenSubMenus] = useState<{ [key: string]: boolean }>(
    {}
  );
  const [expandedSection, setExpandedSection] = useState<string | null>('Main');

  useEffect(() => {
    if (isCollapsed) {
      setOpenSubMenus({});
      setExpandedSection(null);
    }
  }, [isCollapsed]);

  const toggleSection = (section: string) => {
    setExpandedSection(prev => (prev === section ? null : section));
  };

  const toggleSubMenu = (id: string) => {
    setOpenSubMenus(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLogout = () => {
    logout();
    router.push('/signin');
    if (onLinkClick) onLinkClick();
  };

  const renderMenuItems = (items: MenuItem[]) => (
    <div className="space-y-1">
      {items.map((item, index) => {
        const Icon = item.icon;
        const hasSubItems = item.subMenu && item.subMenu.length > 0;
        const isOpen = openSubMenus[item.title];
        const isActive = pathname === item.href;
        const resourceUsage = item.capability
          ? capabilityContext.data?.resources?.[item.capability]
          : undefined;
        const isLocked = resourceUsage?.allowed === false;

        if (item.title === 'Logout') {
          return (
            <button
              key={index}
              onClick={handleLogout}
              className={`flex items-center w-full px-3 py-2 text-sm font-medium leading-5 tracking-[-0.01em] rounded-lg transition-colors text-red-600 hover:bg-red-50 ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}
            >
              <LogOut className="w-5 h-5 shrink-0" />
              {!isCollapsed && (
                <span className="min-w-0 truncate whitespace-nowrap">{item.title}</span>
              )}
            </button>
          );
        }

        return (
          <div key={index}>
            {hasSubItems ? (
              <button
                onClick={() => toggleSubMenu(item.title)}
                title={isLocked ? 'Not included in your current plan' : undefined}
                className={`flex items-center justify-between w-full px-3 py-2 text-sm font-medium leading-5 tracking-[-0.01em] rounded-lg transition-colors hover:bg-gray-200 text-gray-700 ${isLocked ? 'opacity-50' : ''} ${isCollapsed ? 'justify-center' : 'gap-2'}`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Icon className="w-5 h-5 shrink-0" />
                  {!isCollapsed && (
                    <span
                      className={`min-w-0 truncate whitespace-nowrap ${isOpen ? 'font-semibold text-gray-900' : ''}`}
                    >
                      {item.title}
                    </span>
                  )}
                  {!isCollapsed && isLocked && (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  )}
                </div>
                {!isCollapsed && (
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                )}
              </button>
            ) : (
              <a
                href={item.href || '#'}
                title={isLocked ? 'Not included in your current plan' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  router.push(item.href);
                  if (onLinkClick) onLinkClick();
                }}
                className={`flex items-center px-3 py-2 text-sm font-medium leading-5 tracking-[-0.01em] rounded-lg transition-all duration-200 ${isActive ? 'bg-orange-500 text-white shadow-md' : 'text-gray-700 hover:bg-gray-200'} ${isLocked ? 'opacity-50' : ''} ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}
              >
                <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-white' : 'text-gray-500'}`} />
                {!isCollapsed && (
                  <span
                    className={`min-w-0 truncate whitespace-nowrap ${isActive ? 'font-semibold' : ''}`}
                  >
                    {item.title}
                  </span>
                )}
                {!isCollapsed && isLocked && (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                )}
              </a>
            )}
            {!isCollapsed && hasSubItems && isOpen && (
              <div className="mt-1 ml-8 space-y-0.5">
                {item.subMenu!.map((subItem, subIndex) => {
                  const isSubActive = pathname === subItem.href;
                  return (
                    <a
                      key={subIndex}
                      href={subItem.href || '#'}
                      onClick={(e) => {
                        e.preventDefault();
                        router.push(subItem.href);
                        if (onLinkClick) onLinkClick();
                      }}
                      className={`flex items-center px-2.5 py-2 text-[13px] font-medium leading-5 tracking-[-0.005em] rounded-lg transition-colors whitespace-nowrap ${isSubActive ? 'text-orange-600 font-semibold' : 'text-gray-500 hover:text-gray-900'}`}
                    >
                      <span className="min-w-0 truncate">{subItem.title}</span>
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const renderSection = (title: string, items: MenuItem[]) => (
    <nav className="mt-6">
      <div
        className="flex items-center justify-between px-2 mb-2 cursor-pointer group"
        onClick={() => toggleSection(title)}
      >
        {!isCollapsed && (
          <h3 className="text-[11px] font-bold text-gray-400 uppercase tracking-widest group-hover:text-gray-600 transition-colors">
            {title}
          </h3>
        )}
        {!isCollapsed && (
          expandedSection === title ? (
            <Minus className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600" />
          ) : (
            <Plus className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600" />
          )
        )}
      </div>
      {(isCollapsed || expandedSection === title) && renderMenuItems(items)}
    </nav>
  );

  return (
    <div className="flex flex-col space-y-2">
      <nav>
        <div className="flex items-center justify-between px-2 mb-2 cursor-pointer group" onClick={() => toggleSection('Main')}>
          {!isCollapsed && <h3 className="text-[11px] font-bold text-gray-400 uppercase tracking-widest group-hover:text-gray-600 transition-colors">Main</h3>}
          {!isCollapsed && (
            expandedSection === 'Main' ? (
              <Minus className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600" />
            ) : (
              <Plus className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600" />
            )
          )}
        </div>
        {(isCollapsed || expandedSection === 'Main') && renderMenuItems(visibleMainMenuItems)}
      </nav>
      {userRole !== 'customer' && renderSection('Business', listingMenuItems)}
      {userRole !== 'customer' && renderSection('Product', productMenuItems)}
      {userRole !== 'customer' && renderSection('Service', serviceMenuItems)}
      {userRole !== 'customer' && renderSection('Marketing', pluginMenuItems)}
      {renderSection('My Purchases', historyMenuItems)}
      <nav className="mt-6">
        <div className="flex items-center justify-between px-2 mb-2 cursor-pointer group" onClick={() => toggleSection('Account')}>
          {!isCollapsed && <h3 className="text-[11px] font-bold text-gray-400 uppercase tracking-widest group-hover:text-gray-600 transition-colors">Account</h3>}
          {!isCollapsed && (
            expandedSection === 'Account' ? (
              <Minus className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600" />
            ) : (
              <Plus className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600" />
            )
          )}
        </div>
        {(isCollapsed || expandedSection === 'Account') && renderMenuItems(accountMenuItems)}
      </nav>
    </div>
  );
};
