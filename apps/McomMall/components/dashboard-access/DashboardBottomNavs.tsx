'use client';

import { MouseEvent, useEffect, useState } from 'react';
import {
  Building2,
  Compass,
  Grid3X3,
  Home,
  LayoutDashboard,
  MapPin,
  Menu,
  Star,
  Ticket,
  User,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

interface BaseBottomNavProps {
  activePath: string;
  canAccessPage: (pageKey: string) => boolean;
  onNavigate: (href: string) => void;
}

interface BusinessBottomNavViewProps extends BaseBottomNavProps {
  onMore: () => void;
}

function handleNav(
  event: MouseEvent<HTMLAnchorElement>,
  href: string,
  onNavigate: (href: string) => void,
) {
  event.preventDefault();
  onNavigate(href);
}

export function BusinessBottomNavView({
  activePath,
  canAccessPage,
  onNavigate,
  onMore,
}: BusinessBottomNavViewProps) {
  const showLocalMall = canAccessPage('business.localmall');
  const itemClass = (active: boolean) =>
    `flex flex-col items-center justify-center flex-1 py-1 group`;
  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-white/80 backdrop-blur-md border-t border-gray-100 flex items-center justify-around px-2 z-50 pb-safe"
      aria-label="Business dashboard quick navigation"
    >
      <a
        href="/dashboard"
        onClick={(event) => handleNav(event, '/dashboard', onNavigate)}
        className={itemClass(activePath === '/dashboard')}
      >
        <div
          className={`p-1.5 rounded-xl transition-all duration-200 ${
            activePath === '/dashboard'
              ? 'bg-orange-100 text-orange-600'
              : 'text-gray-400 group-hover:text-gray-600'
          }`}
        >
          <LayoutDashboard
            className={`w-6 h-6 ${
              activePath === '/dashboard' ? 'fill-orange-600/10' : ''
            }`}
          />
        </div>
        <span
          className={`text-[10px] font-bold mt-0.5 ${
            activePath === '/dashboard' ? 'text-orange-600' : 'text-gray-400'
          }`}
        >
          Home
        </span>
      </a>

      {showLocalMall ? (
        <a
          href="/dashboard/localmall"
          onClick={(event) =>
            handleNav(event, '/dashboard/localmall', onNavigate)
          }
          className={itemClass(activePath.includes('/dashboard/localmall'))}
        >
          <div
            className={`p-1.5 rounded-xl transition-all duration-200 ${
              activePath.includes('/dashboard/localmall')
                ? 'bg-orange-100 text-orange-600'
                : 'text-gray-400 group-hover:text-gray-600'
            }`}
          >
            <MapPin
              className={`w-6 h-6 ${
                activePath.includes('/dashboard/localmall')
                  ? 'fill-orange-600/10'
                  : ''
              }`}
            />
          </div>
          <span
            className={`text-[10px] font-bold mt-0.5 ${
              activePath.includes('/dashboard/localmall')
                ? 'text-orange-600'
                : 'text-gray-400'
            }`}
          >
            LocalMall
          </span>
        </a>
      ) : null}

      <button
        type="button"
        onClick={onMore}
        className="flex flex-col items-center justify-center flex-1 py-1 group"
      >
        <div className="p-1.5 rounded-xl text-gray-400 group-hover:text-gray-600 transition-all duration-200">
          <Menu className="w-6 h-6" />
        </div>
        <span className="text-[10px] font-bold mt-0.5 text-gray-400">More</span>
      </button>
    </nav>
  );
}

type CustomerTabId = 'home' | 'discover' | 'rewards' | 'more';

const customerTab = (active: boolean) =>
  active
    ? 'bg-[#ff9969] text-[#773005] rounded-full px-4 py-1 scale-90'
    : 'text-[#5a4136] hover:text-[#a14000] px-4 py-1';

export function CustomerBottomNavView({
  activePath,
  canAccessPage,
  onNavigate,
}: BaseBottomNavProps) {
  const [showMore, setShowMore] = useState(false);
  const showDiscover = canAccessPage('main.discover');
  const showRewards = canAccessPage('main.rewards');
  const moreItems: {
    key: string;
    href: string;
    icon: LucideIcon;
    label: string;
  }[] = [
    {
      key: 'explore.localmall',
      href: '/dashboard/localmall',
      icon: Building2,
      label: 'Local Mall',
    },
    {
      key: 'explore.deals',
      href: '/dashboard/deals',
      icon: Ticket,
      label: 'C-V / V-C',
    },
    {
      key: 'account.wallet',
      href: '/dashboard/wallet',
      icon: Wallet,
      label: 'Wallet',
    },
    {
      key: 'account.profile',
      href: '/dashboard/my-profile',
      icon: User,
      label: 'Profile',
    },
  ].filter((item) => canAccessPage(item.key));

  useEffect(() => {
    setShowMore(false);
  }, [activePath]);

  const getActiveTab = (): CustomerTabId => {
    if (activePath === '/dashboard') return 'home';
    if (activePath.startsWith('/dashboard/discover')) return 'discover';
    if (activePath.startsWith('/dashboard/rewards')) return 'rewards';
    if (
      activePath.startsWith('/dashboard/localmall') ||
      activePath.startsWith('/dashboard/wallet') ||
      activePath.startsWith('/dashboard/my-profile') ||
      activePath.startsWith('/dashboard/interests') ||
      activePath.startsWith('/dashboard/deals')
    ) {
      return 'more';
    }
    return 'home';
  };
  const activeTab = getActiveTab();

  const tabs: {
    id: CustomerTabId;
    href?: string;
    icon: LucideIcon;
    label: string;
  }[] = [
    { id: 'home', href: '/dashboard', icon: Home, label: 'Home' },
    ...(showDiscover
      ? [{ id: 'discover' as const, href: '/dashboard/discover', icon: Compass, label: 'Discover' }]
      : []),
    ...(showRewards
      ? [{ id: 'rewards' as const, href: '/dashboard/rewards', icon: Star, label: 'Rewards' }]
      : []),
    ...(moreItems.length > 0
      ? [{ id: 'more' as const, icon: Grid3X3, label: 'More' }]
      : []),
  ];

  return (
    <>
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#fff8f6]/95 backdrop-blur-md border-t border-[#e2bfb0]/30 flex justify-around items-center px-4 pb-4 pt-2 rounded-t-xl shadow-[0px_-4px_20px_rgba(0,0,0,0.05)] md:hidden"
        aria-label="Customer dashboard quick navigation"
      >
        {tabs.map(({ id, href, icon: Icon, label }) => {
          const isActive = activeTab === id;
          if (href) {
            return (
              <a
                key={id}
                href={href}
                onClick={(event) => handleNav(event, href, onNavigate)}
                className={`flex flex-col items-center justify-center transition-all duration-200 ${customerTab(isActive)}`}
              >
                <Icon className="w-5 h-5" />
                <span className="font-label-sm text-label-sm mt-0.5">{label}</span>
              </a>
            );
          }
          return (
            <button
              key={id}
              type="button"
              onClick={() => setShowMore(true)}
              className={`flex flex-col items-center justify-center transition-all duration-200 ${customerTab(isActive)}`}
            >
              <Icon className="w-5 h-5" />
              <span className="font-label-sm text-label-sm mt-0.5">{label}</span>
            </button>
          );
        })}
      </nav>

      {showMore && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          onClick={() => setShowMore(false)}
        >
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div
            className="absolute bottom-0 left-0 right-0 bg-[#fff8f6] rounded-t-3xl p-6 pb-10 shadow-2xl animate-in slide-in-from-bottom duration-300"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-5" />
            <h3 className="text-sm font-extrabold text-[#261812] mb-4">More</h3>
            <div className="grid grid-cols-4 gap-4">
              {moreItems.map(({ key, href, icon: Icon, label }) => {
                const isActive = activePath.startsWith(href);
                return (
                  <a
                    key={key}
                    href={href}
                    onClick={(event) => {
                      setShowMore(false);
                      handleNav(event, href, onNavigate);
                    }}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl transition-all active:scale-95 ${
                      isActive
                        ? 'bg-[#ff9969] text-[#773005]'
                        : 'bg-white text-[#5a4136] hover:bg-[#ffeae1]'
                    }`}
                  >
                    <Icon className="w-6 h-6" />
                    <span className="text-[9px] font-bold text-center leading-tight">
                      {label}
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
