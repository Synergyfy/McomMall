'use client';

import { MouseEvent, useEffect, useState } from 'react';
import {
  ChevronDown,
  LogOut,
  Minus,
  Plus,
} from 'lucide-react';
import {
  normalizePathname,
  type VisiblePage,
  type VisibleSection,
} from '@mcommall/dashboard-access';
import { getDashboardNavIcon } from './nav-icons';

interface DashboardSidebarNavProps {
  navigation: VisibleSection[];
  activePath: string;
  isCollapsed?: boolean;
  onNavigate?: (href: string) => void;
  onLogout?: () => void;
  preview?: boolean;
}

function isPathActive(activePath: string, href: string): boolean {
  return normalizePathname(activePath) === normalizePathname(href);
}

export function DashboardSidebarNav({
  navigation,
  activePath,
  isCollapsed = false,
  onNavigate,
  onLogout,
  preview = false,
}: DashboardSidebarNavProps) {
  const [openSubMenus, setOpenSubMenus] = useState<Record<string, boolean>>({});
  const [expandedSection, setExpandedSection] = useState<string | null>(
    navigation[0]?.key ?? 'main',
  );

  useEffect(() => {
    if (isCollapsed) {
      setOpenSubMenus({});
      setExpandedSection(null);
    } else {
      setExpandedSection((current) => current ?? navigation[0]?.key ?? null);
    }
  }, [isCollapsed, navigation]);

  const handleNavigate = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!onNavigate) return;
    event.preventDefault();
    onNavigate(href);
  };

  const toggleSection = (key: string) => {
    setExpandedSection((previous) => (previous === key ? null : key));
  };

  const toggleSubMenu = (key: string) => {
    setOpenSubMenus((previous) => ({ ...previous, [key]: !previous[key] }));
  };

  const renderSubLink = (
    key: string,
    label: string,
    href: string,
    depth = 0,
    allowed = true,
  ) => {
    const active = isPathActive(activePath, href);
    return (
      <a
        key={key}
        href={href}
        title={allowed ? undefined : 'Access currently unavailable'}
        data-access-allowed={allowed}
        onClick={(event) => handleNavigate(event, href)}
        style={{ paddingLeft: `${10 + depth * 10}px` }}
        className={`flex items-center py-2 pr-2.5 text-[13px] font-medium leading-5 tracking-[-0.005em] rounded-lg transition-colors whitespace-nowrap ${
          active
            ? 'text-orange-600 font-semibold bg-orange-50/70'
            : 'text-gray-500 hover:text-gray-900 hover:bg-gray-200/60'
        }`}
      >
        <span className="min-w-0 truncate">{label}</span>
      </a>
    );
  };

  const renderSubItems = (page: VisiblePage, depth = 0) => {
    const hasSubItems = page.views.length > 0 || page.children.length > 0;
    if (!hasSubItems || isCollapsed) return null;
    const open = openSubMenus[page.key];
    if (!open) return null;
    return (
      <div className="mt-1 ml-5 space-y-0.5 border-l border-gray-200/80 pl-2">
        {page.views.map((view, index) =>
          renderSubLink(
            `${page.key}-view-${index}`,
            view.label,
            view.href,
            depth,
            page.allowed,
          ),
        )}
        {page.children.map((child) => (
          <div key={child.key}>
            {renderSubLink(
              child.key,
              child.label,
              child.href,
              depth,
              child.allowed,
            )}
            {renderSubItems(child, depth + 1)}
          </div>
        ))}
      </div>
    );
  };

  const renderPage = (page: VisiblePage) => {
    const Icon = getDashboardNavIcon(page.icon);
    const hasSubItems = page.views.length > 0 || page.children.length > 0;
    const isOpen = Boolean(openSubMenus[page.key]);
    const isActive = isPathActive(activePath, page.href);

    if (hasSubItems && !isCollapsed) {
      return (
        <div key={page.key}>
          <button
            type="button"
            onClick={() => toggleSubMenu(page.key)}
            title={!page.allowed ? 'Access currently unavailable' : undefined}
            data-access-allowed={page.allowed}
            aria-expanded={isOpen}
            className={`flex items-center justify-between w-full px-3 py-2 text-sm font-medium leading-5 tracking-[-0.01em] rounded-lg transition-colors hover:bg-gray-200 text-gray-700 ${
              isActive ? 'bg-orange-50 text-orange-700' : ''
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Icon
                className={`w-5 h-5 shrink-0 ${
                  isActive ? 'text-orange-600' : 'text-gray-500'
                }`}
              />
              <span
                className={`min-w-0 truncate whitespace-nowrap ${
                  isOpen || isActive ? 'font-semibold' : ''
                }`}
              >
                {page.label}
              </span>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          {renderSubItems(page)}
        </div>
      );
    }

    return (
      <div key={page.key}>
        <a
          href={page.href}
          title={
            !page.allowed
              ? 'Access currently unavailable'
              : isCollapsed
                ? page.label
                : undefined
          }
          data-access-allowed={page.allowed}
          onClick={(event) => handleNavigate(event, page.href)}
          className={`flex items-center px-3 py-2 text-sm font-medium leading-5 tracking-[-0.01em] rounded-lg transition-all duration-200 ${
            isActive
              ? 'bg-orange-500 text-white shadow-md'
              : 'text-gray-700 hover:bg-gray-200'
          } ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}
        >
          <Icon
            className={`w-5 h-5 shrink-0 ${
              isActive ? 'text-white' : 'text-gray-500'
            }`}
          />
          {!isCollapsed && (
            <span
              className={`min-w-0 truncate whitespace-nowrap ${
                isActive ? 'font-semibold' : ''
              }`}
            >
              {page.label}
            </span>
          )}
        </a>
      </div>
    );
  };

  const renderLogout = () => (
    <button
      key="logout"
      type="button"
      onClick={onLogout}
      title={isCollapsed ? 'Logout' : undefined}
      disabled={preview && !onLogout}
      className={`flex items-center w-full px-3 py-2 mt-0.5 text-sm font-medium leading-5 tracking-[-0.01em] rounded-lg transition-colors text-red-600 hover:bg-red-50 disabled:cursor-default disabled:opacity-80 ${
        isCollapsed ? 'justify-center' : 'gap-2.5'
      }`}
    >
      <LogOut className="w-5 h-5 shrink-0" />
      {!isCollapsed && (
        <span className="min-w-0 truncate whitespace-nowrap">Logout</span>
      )}
    </button>
  );

  const renderSection = (section: VisibleSection) => {
    const expanded = isCollapsed || expandedSection === section.key;
    return (
      <nav
        key={section.key}
        className="mt-5 first:mt-0"
        aria-label={`${section.label} navigation`}
        data-access-allowed={section.allowed}
      >
        {!isCollapsed && (
          <button
            type="button"
            onClick={() => toggleSection(section.key)}
            aria-expanded={expanded}
            className="flex w-full items-center justify-between px-2 mb-2 cursor-pointer group"
          >
            <h3 className="text-[11px] font-bold text-gray-400 uppercase tracking-widest group-hover:text-gray-600 transition-colors">
              {section.label}
            </h3>
            {expanded ? (
              <Minus className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600" />
            ) : (
              <Plus className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600" />
            )}
          </button>
        )}
        {isCollapsed && section.key !== navigation[0]?.key && (
          <div className="my-3 h-px bg-gray-200/80" aria-hidden="true" />
        )}
        {expanded && (
          <div className="space-y-1">
            {section.pages.map(renderPage)}
            {section.key === 'account' ? renderLogout() : null}
          </div>
        )}
      </nav>
    );
  };

  if (navigation.length === 0) {
    return (
      <div className="space-y-2 px-2 py-1" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-9 animate-pulse rounded-lg bg-gray-200/70"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col space-y-1">
      {navigation.map(renderSection)}
    </div>
  );
}
