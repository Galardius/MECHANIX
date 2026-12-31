import * as React from 'react';
import {Link, useNavigate, useRouterState} from '@tanstack/react-router';
import {
  CalendarDays,
  ClipboardCheck,
  House,
  Layers,
  LogOut,
  Menu,
  Moon,
  Palette,
  ScanLine,
  Sun,
  User,
} from 'lucide-react';
import {APP_BRAND_NAME, ROLE_LABELS} from '@shared/constants/labels';
import {SIDEBAR_NAV_ITEMS, type NavItemConfig} from '@shared/constants/navigation';
import {useTheme} from '@/app/providers/ThemeProvider';
import {useAppAuth} from '@/app/providers/AuthProvider';
import {useDemoUsers} from '@/hooks/useMechanixData';
import {cn} from '@/lib/utils';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {Separator} from '@/components/ui/separator';
import {PWAInstallButton} from '@/components/pwa/PWAInstallButton';
import {BranchedMenu, type BranchedMenuItem} from './BranchedMenu';
import {ICON_STROKE_WIDTH, NAV_ICON_MAP} from './navIcons';
import {preloadRoute} from '@/routes/preload';

export interface MobileNavigationProps {
  readonly onOpenQrScanner: () => void;
}

function getInitials(fullName: string | undefined): string {
  if (!fullName) return 'טד';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'טד';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`;
}

function isRouteActive(pathname: string, to: string): boolean {
  if (to === '/') return pathname === '/';
  return pathname === to || pathname.startsWith(`${to}/`);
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
      icon: <Icon className="h-[18px] w-[18px]" strokeWidth={ICON_STROKE_WIDTH} />,
      children: item.children?.map((child) => ({
        value: child.id,
        label: child.label,
      })),
    };
  });
}

export function MobileNavigation({onOpenQrScanner}: MobileNavigationProps) {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const pathname = useRouterState({select: (s) => s.location.pathname});
  const search = useRouterState({
    select: (s) => (s.location.search ?? {}) as Record<string, unknown>,
  });
  const {activeUserId, resolvedDark, toggleLightDark} = useTheme();
  const auth = useAppAuth();
  const isAuthenticatedClerk = auth.mode === 'clerk' && auth.principal !== null;
  const {data: users} = useDemoUsers(!isAuthenticatedClerk && auth.mode === 'demo');
  const isDev = import.meta.env.DEV;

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

  const allNavItems = SIDEBAR_NAV_ITEMS;
  const group1 = React.useMemo(() => allNavItems.filter((i) => i.group === 1), [allNavItems]);
  const group2 = React.useMemo(() => allNavItems.filter((i) => i.group === 2), [allNavItems]);
  const group3 = React.useMemo(() => allNavItems.filter((i) => i.group === 3), [allNavItems]);

  const branchedGroup1 = React.useMemo(() => toBranchedItems(group1), [group1]);
  const branchedGroup2 = React.useMemo(() => toBranchedItems(group2), [group2]);
  const branchedGroup3 = React.useMemo(() => toBranchedItems(group3), [group3]);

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
    const activeParent = allNavItems.find((i) => i.children && isRouteActive(pathname, i.to));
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
      if (!isParentWithChildren) {
        setDrawerOpen(false);
      }
      void navigate({to: target.to, search: target.search});
    },
    [allNavItems, navigate, targetMap],
  );

  const handlePreloadIntent = React.useCallback(
    (value: string) => {
      const target = targetMap.get(value);
      if (!target) return;
      preloadRoute(target.to);
    },
    [targetMap],
  );

  const isHomeActive = isRouteActive(pathname, '/');
  const isMaintenanceActive = isRouteActive(pathname, '/maintenance');
  const isInspectionsActive = isRouteActive(pathname, '/inspections');
  const isDevRouteActive = isDev ? isRouteActive(pathname, '/dev/design-system') : false;
  const isDrawerRouteActive =
    !isHomeActive &&
    !isMaintenanceActive &&
    !isInspectionsActive &&
    (SIDEBAR_NAV_ITEMS.some((item) => isRouteActive(pathname, item.to)) || isDevRouteActive);
  const isMenuActive = drawerOpen || isDrawerRouteActive;

  return (
    <>
      {/* Compact Fixed Bottom Navigation: R→L (RTL start→end): בית, טיפולים, סריקה, ביקורות, תפריט */}
      <nav
        dir="rtl"
        aria-label="ניווט תחתון"
        className="no-print pb-safe-bottom fixed inset-x-0 bottom-0 z-[var(--z-header)] border-t border-border/85 bg-card/88 shadow-[var(--shadow-bottom-nav)] backdrop-blur-md lg:hidden"
      >
        <div className="grid h-14 grid-cols-5 items-center px-1">
          <Link
            to="/"
            aria-current={isHomeActive ? 'page' : undefined}
            className={cn(
              'relative flex h-full flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav)] text-[11px] leading-tight whitespace-nowrap transition-colors',
              isHomeActive
                ? 'font-semibold text-[var(--sidebar-active-fg)]'
                : 'font-medium text-muted-foreground hover:text-foreground',
            )}
          >
            {isHomeActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2px] w-6 rounded-b-full bg-[var(--sidebar-active-indicator)]"
              />
            ) : null}
            <House className="h-[18px] w-[18px]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>בית</span>
          </Link>

          <Link
            to="/maintenance"
            onTouchStart={() => preloadRoute('/maintenance')}
            onPointerDown={() => preloadRoute('/maintenance')}
            aria-current={isMaintenanceActive ? 'page' : undefined}
            className={cn(
              'relative flex h-full flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav)] text-[11px] leading-tight whitespace-nowrap transition-colors',
              isMaintenanceActive
                ? 'font-semibold text-[var(--sidebar-active-fg)]'
                : 'font-medium text-muted-foreground hover:text-foreground',
            )}
          >
            {isMaintenanceActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2px] w-6 rounded-b-full bg-[var(--sidebar-active-indicator)]"
              />
            ) : null}
            <CalendarDays className="h-[18px] w-[18px]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>טיפולים</span>
          </Link>

          {/* Compact Center Scan Action */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenQrScanner}
              aria-label="סריקת ציוד"
              className="mech-btn-primary inline-flex h-10 w-10 items-center justify-center rounded-[12px] text-primary-foreground active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ScanLine className="h-[18px] w-[18px]" strokeWidth={ICON_STROKE_WIDTH} />
            </button>
          </div>

          <Link
            to="/inspections"
            onTouchStart={() => preloadRoute('/inspections')}
            onPointerDown={() => preloadRoute('/inspections')}
            aria-current={isInspectionsActive ? 'page' : undefined}
            className={cn(
              'relative flex h-full flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav)] text-[11px] leading-tight whitespace-nowrap transition-colors',
              isInspectionsActive
                ? 'font-semibold text-[var(--sidebar-active-fg)]'
                : 'font-medium text-muted-foreground hover:text-foreground',
            )}
          >
            {isInspectionsActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2px] w-6 rounded-b-full bg-[var(--sidebar-active-indicator)]"
              />
            ) : null}
            <ClipboardCheck className="h-[18px] w-[18px]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>ביקורות</span>
          </Link>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="פתיחת תפריט ניווט מלא"
            aria-expanded={drawerOpen}
            className={cn(
              'relative flex h-full flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav)] text-[11px] leading-tight whitespace-nowrap transition-colors cursor-pointer',
              isMenuActive
                ? 'font-semibold text-[var(--sidebar-active-fg)]'
                : 'font-medium text-muted-foreground hover:text-foreground',
            )}
          >
            {isMenuActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2px] w-6 rounded-b-full bg-[var(--sidebar-active-indicator)]"
              />
            ) : null}
            <Menu className="h-[18px] w-[18px]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>תפריט</span>
          </button>
        </div>
      </nav>

      {/* Mobile Navigation Drawer with BranchedMenu & Bottom-Anchored Profile */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="start" size="nav" className="bg-sidebar text-sidebar-foreground">
          <SheetHeader className="border-sidebar-border/80 py-3">
            <SheetTitle className="mech-wordmark text-foreground">{APP_BRAND_NAME}</SheetTitle>
          </SheetHeader>
          <SheetBody className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 py-2.5">
            <div dir="rtl" aria-label="תפריט ניווט נייד" className="flex flex-1 flex-col">
              <div className="space-y-2.5">
                <div>
                  <div className="mb-1 px-2.5 text-[11px] font-semibold text-muted-foreground/80">
                    תפעול
                  </div>
                  <BranchedMenu
                    items={branchedGroup1}
                    activeValue={activeValue}
                    openValues={openValues}
                    onSelect={handleSelect}
                    onToggle={handleToggle}
                    onItemIntent={handlePreloadIntent}
                    rowHeight={32}
                    fontSize={13}
                    ariaLabel="תפעול"
                  />
                </div>

                <Separator className="bg-sidebar-border/70" />

                <div>
                  <div className="mb-1 px-2.5 text-[11px] font-semibold text-muted-foreground/80">
                    מידע מקצועי
                  </div>
                  <BranchedMenu
                    items={branchedGroup2}
                    activeValue={activeValue}
                    openValues={openValues}
                    onSelect={handleSelect}
                    onToggle={handleToggle}
                    onItemIntent={handlePreloadIntent}
                    rowHeight={32}
                    fontSize={13}
                    ariaLabel="מידע מקצועי"
                  />
                </div>

                <Separator className="bg-sidebar-border/70" />

                <div>
                  <div className="mb-1 px-2.5 text-[11px] font-semibold text-muted-foreground/80">
                    ניהול
                  </div>
                  <BranchedMenu
                    items={branchedGroup3}
                    activeValue={activeValue}
                    openValues={openValues}
                    onSelect={handleSelect}
                    onToggle={handleToggle}
                    onItemIntent={handlePreloadIntent}
                    rowHeight={32}
                    fontSize={13}
                    ariaLabel="ניהול"
                  />
                </div>

                {isDev ? (
                  <>
                    <Separator className="bg-sidebar-border/70" />
                    <Link
                      to="/dev/design-system"
                      onClick={() => setDrawerOpen(false)}
                      aria-current={isDevRouteActive ? 'page' : undefined}
                      className={cn(
                        'group relative flex min-h-[38px] items-center gap-2.5 rounded-[var(--radius-nav)] px-2.5 text-[13px] transition-colors duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                        isDevRouteActive
                          ? 'bg-[var(--sidebar-active-bg)] font-semibold text-[var(--sidebar-active-fg)]'
                          : 'bg-transparent font-medium text-muted-foreground hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground',
                      )}
                    >
                      <Layers className="h-[18px] w-[18px] shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
                      <span>קטלוג רכיבים</span>
                    </Link>
                  </>
                ) : null}
              </div>

              {/* Bottom-Anchored Profile, Theme & Session Controls */}
              <div className="mt-auto space-y-2 pt-3 pb-safe-bottom">
                <Separator className="bg-sidebar-border/75" />

                <div className="flex items-center justify-between gap-2 rounded-[var(--radius-nav)] border border-sidebar-border/80 bg-secondary/35 px-2.5 py-2">
                  <Link
                    to="/profile"
                    onTouchStart={() => preloadRoute('/profile')}
                    onPointerDown={() => preloadRoute('/profile')}
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-w-0 flex-1 items-center gap-2"
                  >
                    <span
                      aria-hidden="true"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-accent text-[11.5px] font-semibold text-accent-foreground"
                    >
                      {userInitials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold leading-tight text-foreground">
                        {displayUserName}
                      </span>
                      <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                        {displayRoleLabel}
                      </span>
                    </span>
                  </Link>

                  <button
                    type="button"
                    onClick={toggleLightDark}
                    aria-label={resolvedDark ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-sidebar-border/80 bg-card/70 text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                  >
                    {resolvedDark ? (
                      <Sun className="h-3.5 w-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                    ) : (
                      <Moon className="h-3.5 w-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <Link
                    to="/profile"
                    onTouchStart={() => preloadRoute('/profile')}
                    onPointerDown={() => preloadRoute('/profile')}
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-[var(--radius-nav)] border border-sidebar-border/75 bg-secondary/30 px-2 text-[12px] font-medium text-foreground transition-colors hover:bg-[var(--sidebar-hover-bg)]"
                  >
                    <User className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
                    <span>פרופיל</span>
                  </Link>
                  <Link
                    to="/settings/appearance"
                    onTouchStart={() => preloadRoute('/settings/appearance')}
                    onPointerDown={() => preloadRoute('/settings/appearance')}
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-[var(--radius-nav)] border border-sidebar-border/75 bg-secondary/30 px-2 text-[12px] font-medium text-foreground transition-colors hover:bg-[var(--sidebar-hover-bg)]"
                  >
                    <Palette className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
                    <span>מראה</span>
                  </Link>
                </div>

                <PWAInstallButton variant="secondary" size="xs" className="w-full justify-center" />

                {isAuthenticatedClerk ? (
                  <button
                    type="button"
                    disabled={auth.isLoggingOut}
                    onClick={() => {
                      setDrawerOpen(false);
                      void auth.logout();
                    }}
                    className="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-[var(--radius-nav)] px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground disabled:opacity-50 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                    <span>יציאה מהמערכת</span>
                  </button>
                ) : (
                  <Link
                    to="/login"
                    onTouchStart={() => preloadRoute('/login')}
                    onPointerDown={() => preloadRoute('/login')}
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-[var(--radius-nav)] px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground"
                  >
                    <LogOut className="h-3.5 w-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                    <span>מעבר למסך התחברות</span>
                  </Link>
                )}
              </div>
            </div>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}
