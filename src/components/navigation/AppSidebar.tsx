import * as React from 'react';
import {Link, useRouterState} from '@tanstack/react-router';
import {Layers, PanelRightClose, PanelRightOpen} from 'lucide-react';
import {APP_BRAND_NAME} from '@shared/constants/labels';
import {SIDEBAR_NAV_ITEMS, type NavItemConfig} from '@shared/constants/navigation';
import {cn} from '@/lib/utils';
import {useTheme} from '@/app/providers/ThemeProvider';
import {Button} from '@/components/ui/button';
import {Separator} from '@/components/ui/separator';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {ICON_STROKE_WIDTH, NAV_ICON_MAP} from './navIcons';

function isRouteActive(currentPath: string, itemPath: string): boolean {
  if (itemPath === '/') {
    return currentPath === '/';
  }
  return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
}

function SidebarNavItem({
  item,
  collapsed,
  active,
  onSelect,
}: {
  readonly item: NavItemConfig;
  readonly collapsed: boolean;
  readonly active: boolean;
  readonly onSelect?: () => void;
}) {
  const Icon = NAV_ICON_MAP[item.icon];

  const linkNode = (
    <Link
      to={item.to}
      onClick={onSelect}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex min-h-[40px] items-center rounded-[var(--radius-nav)] text-[length:var(--fs-nav)] transition-colors duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        collapsed ? 'justify-center px-0' : 'gap-3 px-3',
        active
          ? 'bg-[var(--sidebar-active-bg)] font-semibold text-[var(--sidebar-active-fg)]'
          : 'bg-transparent font-medium text-sidebar-foreground hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground',
      )}
    >
      {/* Thin inner active indicator on the RTL start (right) edge — zero layout shift */}
      {active ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-[var(--sidebar-active-indicator)]"
        />
      ) : null}
      <Icon
        className={cn(
          'h-[var(--icon-nav)] w-[var(--icon-nav)] shrink-0 transition-colors duration-[var(--duration-fast)]',
          active
            ? 'text-[var(--sidebar-active-fg)]'
            : 'text-muted-foreground group-hover:text-foreground',
        )}
        strokeWidth={ICON_STROKE_WIDTH}
      />
      {!collapsed ? (
        <span className="truncate">{item.label}</span>
      ) : (
        <span className="sr-only">{item.label}</span>
      )}
    </Link>
  );

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
        <TooltipContent side="left" sideOffset={10}>
          {item.label}
        </TooltipContent>
      </Tooltip>
    );
  }

  return linkNode;
}

export function AppSidebar() {
  const {preferences, toggleSidebarCollapsed} = useTheme();
  const collapsed = preferences.sidebarCollapsed;
  const pathname = useRouterState({select: (s) => s.location.pathname});

  const group1 = React.useMemo(() => SIDEBAR_NAV_ITEMS.filter((i) => i.group === 1), []);
  const group2 = React.useMemo(() => SIDEBAR_NAV_ITEMS.filter((i) => i.group === 2), []);
  const group3 = React.useMemo(() => SIDEBAR_NAV_ITEMS.filter((i) => i.group === 3), []);

  const devLinkNode = import.meta.env.DEV
    ? (() => {
        const isDevRouteActive = isRouteActive(pathname, '/dev/design-system');
        return (
          <Link
            to="/dev/design-system"
            aria-current={isDevRouteActive ? 'page' : undefined}
            className={cn(
              'group relative flex min-h-[40px] items-center rounded-[var(--radius-nav)] text-[length:var(--fs-nav)] transition-colors duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              collapsed ? 'justify-center px-0' : 'gap-3 px-3',
              isDevRouteActive
                ? 'bg-[var(--sidebar-active-bg)] font-semibold text-[var(--sidebar-active-fg)]'
                : 'bg-transparent font-medium text-muted-foreground hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground',
            )}
          >
            {isDevRouteActive ? (
              <span
                aria-hidden="true"
                className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-[var(--sidebar-active-indicator)]"
              />
            ) : null}
            <Layers
              className={cn(
                'h-[var(--icon-nav)] w-[var(--icon-nav)] shrink-0 transition-colors duration-[var(--duration-fast)]',
                isDevRouteActive
                  ? 'text-[var(--sidebar-active-fg)]'
                  : 'text-muted-foreground group-hover:text-foreground',
              )}
              strokeWidth={ICON_STROKE_WIDTH}
            />
            {!collapsed ? (
              <span className="truncate">קטלוג רכיבים</span>
            ) : (
              <span className="sr-only">קטלוג רכיבים</span>
            )}
          </Link>
        );
      })()
    : null;

  return (
    <aside
      aria-label="ניווט ראשי"
      data-collapsed={collapsed ? 'true' : 'false'}
      className={cn(
        'no-print hidden lg:flex lg:flex-col lg:shrink-0 border-e border-sidebar-border/80 bg-sidebar text-sidebar-foreground transition-[width] duration-[var(--duration-default)] ease-[var(--ease-standard)]',
        collapsed ? 'w-[var(--sidebar-width-collapsed)]' : 'w-[var(--sidebar-width)]',
      )}
    >
      {/* Branding Row: MECHANIX wordmark at start (right), collapse toggle at opposite end */}
      <div
        className={cn(
          'flex min-h-[var(--header-height)] items-center',
          collapsed ? 'flex-col justify-center gap-0.5 px-2 py-1.5' : 'justify-between gap-2 px-4',
        )}
      >
        <Link
          to="/"
          className="inline-flex items-center rounded-[var(--radius-nav)] py-1 focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={APP_BRAND_NAME}
        >
          {collapsed ? (
            <span className="mech-wordmark text-foreground">M</span>
          ) : (
            <span className="mech-wordmark text-foreground">{APP_BRAND_NAME}</span>
          )}
        </Link>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={toggleSidebarCollapsed}
              aria-label={collapsed ? 'הרחבת תפריט צד' : 'כיווץ תפריט צד'}
              aria-expanded={!collapsed}
              className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground"
            >
              {collapsed ? (
                <PanelRightOpen className="h-[18px] w-[18px]" strokeWidth={ICON_STROKE_WIDTH} />
              ) : (
                <PanelRightClose className="h-[18px] w-[18px]" strokeWidth={ICON_STROKE_WIDTH} />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left" sideOffset={10}>
            {collapsed ? 'הרחבת תפריט צד' : 'כיווץ תפריט צד'}
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Navigation Hierarchy: Group 1, Separator, Group 2, Bottom-anchored Settings */}
      <nav className="flex flex-1 flex-col overflow-y-auto px-2.5 py-2">
        <div className="space-y-3.5">
          <ul className="space-y-0.5">
            {group1.map((item) => (
              <li key={item.id}>
                <SidebarNavItem
                  item={item}
                  collapsed={collapsed}
                  active={isRouteActive(pathname, item.to)}
                />
              </li>
            ))}
          </ul>

          <Separator className="bg-sidebar-border/75" />

          <ul className="space-y-0.5">
            {group2.map((item) => (
              <li key={item.id}>
                <SidebarNavItem
                  item={item}
                  collapsed={collapsed}
                  active={isRouteActive(pathname, item.to)}
                />
              </li>
            ))}
          </ul>

          {/* Development-only Design System catalog link (excluded from production builds) */}
          {devLinkNode ? (
            <>
              <Separator className="bg-sidebar-border/75" />
              <ul className="space-y-0.5">
                <li>
                  {collapsed ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{devLinkNode}</TooltipTrigger>
                      <TooltipContent side="left" sideOffset={10}>
                        קטלוג רכיבים (פיתוח)
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    devLinkNode
                  )}
                </li>
              </ul>
            </>
          ) : null}
        </div>

        {/* Bottom-anchored Settings */}
        <div className="mt-auto pt-4">
          <Separator className="mb-3 bg-sidebar-border/75" />
          <ul className="space-y-0.5">
            {group3.map((item) => (
              <li key={item.id}>
                <SidebarNavItem
                  item={item}
                  collapsed={collapsed}
                  active={isRouteActive(pathname, item.to)}
                />
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </aside>
  );
}
