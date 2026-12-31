import * as React from 'react';
import {Link, useNavigate, useRouterState} from '@tanstack/react-router';
import {
  ChevronsUpDown,
  Layers,
  LogOut,
  Moon,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  ScanLine,
  Settings,
  Sun,
  User,
} from 'lucide-react';
import {APP_BRAND_NAME, ROLE_LABELS} from '@shared/constants/labels';
import {SIDEBAR_NAV_ITEMS, type NavItemConfig} from '@shared/constants/navigation';
import {cn} from '@/lib/utils';
import {useTheme} from '@/app/providers/ThemeProvider';
import {useAppAuth} from '@/app/providers/AuthProvider';
import {useDemoUsers} from '@/hooks/useMechanixData';
import {Button} from '@/components/ui/button';
import {Separator} from '@/components/ui/separator';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {BranchedMenu, type BranchedMenuItem} from './BranchedMenu';
import {ICON_STROKE_WIDTH, NAV_ICON_MAP} from './navIcons';
import {preloadRoute} from '@/routes/preload';

export interface AppSidebarProps {
  readonly onOpenQrScanner: () => void;
}

function getInitials(fullName: string | undefined): string {
  if (!fullName) return 'טד';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'טד';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`;
}

function isRouteActive(currentPath: string, itemPath: string): boolean {
  if (itemPath === '/') {
    return currentPath === '/';
  }
  return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
}

function buildActiveValue(
  items: readonly NavItemConfig[],
  pathname: string,
  search: Record<string, unknown>,
): string {
  for (const item of items) {
    if (item.children) {
      for (const child of item.children) {
        if (pathname === child.to && child.search) {
          const allMatch = Object.entries(child.search).every(
            ([k, v]) => String(search[k] ?? '') === v,
          );
          if (allMatch) return child.id;
        }
      }
      for (const child of item.children) {
        if (pathname === child.to && !child.search && Object.keys(search).length === 0) {
          return child.id;
        }
      }
    }
    if (isRouteActive(pathname, item.to)) {
      return item.id;
    }
  }
  return '';
}

function toBranchedItems(items: readonly NavItemConfig[]): BranchedMenuItem[] {
  return items.map((item) => {
    const Icon = NAV_ICON_MAP[item.icon];
    return {
      value: item.id,
      label: item.label,
      icon: (
        <Icon className="h-[var(--icon-nav)] w-[var(--icon-nav)]" strokeWidth={ICON_STROKE_WIDTH} />
      ),
      children: item.children?.map((child) => ({
        value: child.id,
        label: child.label,
      })),
    };
  });
}

function CollapsedNavItem({
  item,
  active,
}: {
  readonly item: NavItemConfig;
  readonly active: boolean;
}) {
  const Icon = NAV_ICON_MAP[item.icon];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to={item.to}
          onMouseEnter={() => preloadRoute(item.to)}
          onFocus={() => preloadRoute(item.to)}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'group relative flex min-h-[44px] items-center justify-center rounded-[var(--radius-nav)] px-0 transition-colors duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
            active
              ? 'bg-[var(--sidebar-active-bg)] font-semibold text-[var(--sidebar-active-fg)]'
              : 'bg-transparent font-medium text-sidebar-foreground hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground',
          )}
        >
          {active ? (
            <span
              aria-hidden="true"
              className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-[var(--sidebar-active-indicator)]"
            />
          ) : null}
          <Icon
            className={cn(
              'h-[var(--icon-nav)] w-[var(--icon-nav)] shrink-0',
              active
                ? 'text-[var(--sidebar-active-fg)]'
                : 'text-muted-foreground group-hover:text-foreground',
            )}
            strokeWidth={ICON_STROKE_WIDTH}
          />
          <span className="sr-only">{item.label}</span>
        </Link>
      </TooltipTrigger>
      <TooltipContent side="left" sideOffset={10}>
        {item.label}
      </TooltipContent>
    </Tooltip>
  );
}

export function AppSidebar({onOpenQrScanner}: AppSidebarProps) {
  const navigate = useNavigate();
  const {activeUserId, preferences, resolvedDark, toggleLightDark, toggleSidebarCollapsed} =
    useTheme();
  const auth = useAppAuth();
  const collapsed = preferences.sidebarCollapsed;
  const pathname = useRouterState({select: (s) => s.location.pathname});
  const search = useRouterState({
    select: (s) => (s.location.search ?? {}) as Record<string, unknown>,
  });
  const allNavItems = SIDEBAR_NAV_ITEMS;

  const isAuthenticatedClerk = auth.mode === 'clerk' && auth.principal !== null;
  const {data: users} = useDemoUsers(!isAuthenticatedClerk && auth.mode === 'demo');

  const activeUser = React.useMemo(
    () =>
      isAuthenticatedClerk
        ? undefined
        : users?.find((u) => u.userId === activeUserId) ?? users?.[0],
    [isAuthenticatedClerk, users, activeUserId],
  );

  const displayUserName = isAuthenticatedClerk
    ? auth.principal.fullName
    : activeUser?.fullName ?? 'משתמש מערכת';
  const displayRoleLabel = isAuthenticatedClerk
    ? ROLE_LABELS[auth.principal.role]
    : activeUser
      ? ROLE_LABELS[activeUser.role]
      : 'צוות תחזוקה';
  const userInitials = React.useMemo(
    () => getInitials(isAuthenticatedClerk ? auth.principal.fullName : activeUser?.fullName),
    [isAuthenticatedClerk, auth.principal, activeUser],
  );

  const group1 = React.useMemo(() => allNavItems.filter((i) => i.group === 1), [allNavItems]);
  const group2 = React.useMemo(() => allNavItems.filter((i) => i.group === 2), [allNavItems]);
  const group3 = React.useMemo(() => allNavItems.filter((i) => i.group === 3), [allNavItems]);

  const targetMap = React.useMemo(() => {
    const map = new Map<string, {to: string; search?: Record<string, string>}>();
    for (const item of allNavItems) {
      map.set(item.id, {to: item.to});
      for (const child of item.children ?? []) {
        map.set(child.id, {to: child.to, search: child.search});
      }
    }
    return map;
  }, [allNavItems]);

  const activeValue = React.useMemo(
    () => buildActiveValue(allNavItems, pathname, search),
    [allNavItems, pathname, search],
  );

  const defaultOpenValues = React.useMemo(() => {
    const activeParent = allNavItems.find(
      (i) => i.children && isRouteActive(pathname, i.to),
    );
    return activeParent ? [activeParent.id] : [];
  }, [allNavItems, pathname]);

  const [openOverride, setOpenOverride] = React.useState<{
    readonly pathname: string;
    readonly values: string[];
  } | null>(null);

  const openValues =
    openOverride && openOverride.pathname === pathname ? openOverride.values : defaultOpenValues;

  const handleToggle = React.useCallback(
    (value: string, open: boolean) => {
      setOpenOverride({pathname, values: open ? [value] : []});
    },
    [pathname],
  );

  const handleSelect = React.useCallback(
    (value: string) => {
      const target = targetMap.get(value);
      if (!target) return;
      const isParentWithChildren = allNavItems.some((i) => i.id === value && i.children?.length);
      const parentOfChild = allNavItems.find((i) => i.children?.some((c) => c.id === value));
      if (!isParentWithChildren && !parentOfChild) {
        setOpenOverride({pathname, values: []});
      }
      void navigate({to: target.to, search: target.search});
    },
    [allNavItems, navigate, pathname, targetMap],
  );

  const handlePreloadIntent = React.useCallback(
    (value: string) => {
      const target = targetMap.get(value);
      if (!target) return;
      preloadRoute(target.to);
    },
    [targetMap],
  );

  const branchedGroup1 = React.useMemo(() => toBranchedItems(group1), [group1]);
  const branchedGroup2 = React.useMemo(() => toBranchedItems(group2), [group2]);
  const branchedGroup3 = React.useMemo(() => toBranchedItems(group3), [group3]);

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
                'h-[var(--icon-nav)] w-[var(--icon-nav)] shrink-0',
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
      dir="rtl"
      aria-label="ניווט ראשי"
      data-collapsed={collapsed ? 'true' : 'false'}
      className={cn(
        'no-print hidden lg:flex lg:flex-col lg:shrink-0 border-e border-sidebar-border/80 bg-sidebar text-sidebar-foreground transition-[width] duration-[var(--duration-default)] ease-[var(--ease-standard)]',
        collapsed ? 'w-[var(--sidebar-width-collapsed)]' : 'w-[var(--sidebar-width)]',
      )}
    >
      {/* Branding Row */}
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
          <span className="mech-wordmark text-foreground">{collapsed ? 'M' : APP_BRAND_NAME}</span>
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

      {/* Navigation Hierarchy */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 py-1.5">
        {collapsed ? (
          <div className="space-y-2">
            <ul className="space-y-0.5">
              {group1.map((item) => (
                <li key={item.id}>
                  <CollapsedNavItem item={item} active={isRouteActive(pathname, item.to)} />
                </li>
              ))}
            </ul>
            <Separator className="bg-sidebar-border/75" />
            <ul className="space-y-0.5">
              {group2.map((item) => (
                <li key={item.id}>
                  <CollapsedNavItem item={item} active={isRouteActive(pathname, item.to)} />
                </li>
              ))}
            </ul>
            <Separator className="bg-sidebar-border/75" />
            <ul className="space-y-0.5">
              {group3.map((item) => (
                <li key={item.id}>
                  <CollapsedNavItem item={item} active={isRouteActive(pathname, item.to)} />
                </li>
              ))}
            </ul>
            {devLinkNode ? (
              <>
                <Separator className="bg-sidebar-border/75" />
                {devLinkNode}
              </>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2">
            <div>
              <div className="mb-1 px-2.5 text-[11.5px] font-semibold text-muted-foreground/80">
                תפעול
              </div>
              <BranchedMenu
                items={branchedGroup1}
                activeValue={activeValue}
                openValues={openValues}
                onSelect={handleSelect}
                onToggle={handleToggle}
                onItemIntent={handlePreloadIntent}
                ariaLabel="תפעול"
              />
            </div>

            <Separator className="bg-sidebar-border/70" />

            <div>
              <div className="mb-1 px-2.5 text-[11.5px] font-semibold text-muted-foreground/80">
                מידע מקצועי
              </div>
              <BranchedMenu
                items={branchedGroup2}
                activeValue={activeValue}
                openValues={openValues}
                onSelect={handleSelect}
                onToggle={handleToggle}
                onItemIntent={handlePreloadIntent}
                ariaLabel="מידע מקצועי"
              />
            </div>

            <Separator className="bg-sidebar-border/70" />

            <div>
              <div className="mb-1 px-2.5 text-[11.5px] font-semibold text-muted-foreground/80">
                ניהול
              </div>
              <BranchedMenu
                items={branchedGroup3}
                activeValue={activeValue}
                openValues={openValues}
                onSelect={handleSelect}
                onToggle={handleToggle}
                onItemIntent={handlePreloadIntent}
                ariaLabel="ניהול"
              />
            </div>

            {devLinkNode ? (
              <>
                <Separator className="bg-sidebar-border/70" />
                {devLinkNode}
              </>
            ) : null}
          </div>
        )}
      </div>

      {/* Compact Bottom-Anchored Sidebar Footer: User Profile + Inline QR & Theme Controls */}
      <div
        className={cn(
          'mt-auto border-t border-sidebar-border/80 px-2 py-2',
          collapsed ? 'flex flex-col items-center gap-1.5' : 'flex items-center gap-1',
        )}
      >
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`פרופיל משתמש ${userInitials}`}
                  className={cn(
                    'group flex items-center rounded-[var(--radius-nav)] transition-colors hover:bg-[var(--sidebar-hover-bg)] focus-visible:outline-2 focus-visible:outline-ring cursor-pointer',
                    collapsed ? 'justify-center p-0.5' : 'min-w-0 flex-1 gap-2 px-1.5 py-1 text-start',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-accent text-[11.5px] font-semibold text-accent-foreground transition-colors group-hover:border-input"
                  >
                    {userInitials}
                  </span>
                  {!collapsed ? (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-semibold leading-tight text-foreground">
                          {displayUserName}
                        </span>
                        <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                          {displayRoleLabel}
                        </span>
                      </span>
                      <ChevronsUpDown
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground/65 transition-colors group-hover:text-foreground"
                        strokeWidth={ICON_STROKE_WIDTH}
                        aria-hidden="true"
                      />
                    </>
                  ) : null}
                </button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            {collapsed ? (
              <TooltipContent side="left" sideOffset={10}>
                {displayUserName}
              </TooltipContent>
            ) : null}
          </Tooltip>
          <DropdownMenuContent side="top" align="start" sideOffset={8} className="w-56">
            <DropdownMenuLabel>
              <div className="truncate">{displayUserName}</div>
              <div className="text-[length:var(--fs-badge)] font-normal text-muted-foreground">
                {displayRoleLabel}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link
                to="/profile"
                onMouseEnter={() => preloadRoute('/profile')}
                onFocus={() => preloadRoute('/profile')}
              >
                <User className="h-4 w-4 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
                <span>פרופיל אישי</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link
                to="/settings/appearance"
                onMouseEnter={() => preloadRoute('/settings/appearance')}
                onFocus={() => preloadRoute('/settings/appearance')}
              >
                <Palette className="h-4 w-4 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
                <span>מראה ותצוגה</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault();
                toggleLightDark();
              }}
            >
              {resolvedDark ? (
                <Sun className="h-4 w-4 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
              ) : (
                <Moon className="h-4 w-4 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
              )}
              <span>{resolvedDark ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'}</span>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link
                to="/settings"
                onMouseEnter={() => preloadRoute('/settings')}
                onFocus={() => preloadRoute('/settings')}
              >
                <Settings className="h-4 w-4 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
                <span>הגדרות</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {isAuthenticatedClerk ? (
              <DropdownMenuItem
                disabled={auth.isLoggingOut}
                onSelect={(event) => {
                  event.preventDefault();
                  void auth.logout();
                }}
              >
                <LogOut className="h-4 w-4 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
                <span>יציאה מהמערכת</span>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem asChild>
                <Link
                  to="/login"
                  onMouseEnter={() => preloadRoute('/login')}
                  onFocus={() => preloadRoute('/login')}
                >
                  <LogOut className="h-4 w-4 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
                  <span>מעבר למסך התחברות</span>
                </Link>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <div className={cn('flex items-center gap-0.5', collapsed && 'flex-col')}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onOpenQrScanner}
                aria-label="סריקת קוד QR"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-nav)] text-muted-foreground transition-colors hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring cursor-pointer"
              >
                <ScanLine className="h-4 w-4" strokeWidth={ICON_STROKE_WIDTH} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="left" sideOffset={10}>
              סריקת ציוד (QR)
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={toggleLightDark}
                aria-label={resolvedDark ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-nav)] text-muted-foreground transition-colors hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring cursor-pointer"
              >
                {resolvedDark ? (
                  <Sun className="h-4 w-4" strokeWidth={ICON_STROKE_WIDTH} />
                ) : (
                  <Moon className="h-4 w-4" strokeWidth={ICON_STROKE_WIDTH} />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="left" sideOffset={10}>
              {resolvedDark ? 'מצב בהיר' : 'מצב כהה'}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </aside>
  );
}
