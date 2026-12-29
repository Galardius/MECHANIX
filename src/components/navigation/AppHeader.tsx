import * as React from 'react';
import {Link, useCanGoBack, useNavigate, useRouter, useRouterState} from '@tanstack/react-router';
import {
  ArrowRight,
  Bell,
  ChevronLeft,
  ListChecks,
  LogOut,
  Moon,
  Palette,
  ScanLine,
  Search,
  Settings,
  Sun,
  User,
  X,
} from 'lucide-react';
import {APP_BRAND_NAME, ROLE_LABELS} from '@shared/constants/labels';
import {ROUTE_BREADCRUMBS} from '@shared/constants/navigation';
import {resolveDataProviderMode} from '@/services/providerFactory';
import {useTheme} from '@/app/providers/ThemeProvider';
import {useAppAuth} from '@/app/providers/AuthProvider';
import {useDemoUsers, useOperationalAlerts} from '@/hooks/useDemoData';
import {cn} from '@/lib/utils';
import {Button} from '@/components/ui/button';
import {Separator} from '@/components/ui/separator';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {GlobalSearch} from './GlobalSearch';
import {ICON_STROKE_WIDTH} from './navIcons';

export interface AppHeaderProps {
  readonly onOpenQrScanner: () => void;
}

function getInitials(fullName: string | undefined): string {
  if (!fullName) return 'טד';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'טד';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`;
}

function buildBreadcrumbs(
  pathname: string,
): readonly {readonly label: string; readonly to: string; readonly isHome?: boolean}[] {
  const homeLabel = ROUTE_BREADCRUMBS['/']?.label ?? 'בית';
  const equipmentLabel = ROUTE_BREADCRUMBS['/equipment']?.label ?? 'ציוד ומערכות';

  if (pathname === '/') {
    return [{label: homeLabel, to: '/', isHome: true}];
  }

  if (pathname.startsWith('/equipment/') && pathname !== '/equipment/') {
    const eqId = decodeURIComponent(pathname.replace('/equipment/', ''));
    return [
      {label: homeLabel, to: '/', isHome: true},
      {label: equipmentLabel, to: '/equipment'},
      {label: eqId, to: pathname},
    ];
  }

  if (import.meta.env.DEV && pathname === '/dev/design-system') {
    return [
      {label: homeLabel, to: '/', isHome: true},
      {label: 'קטלוג רכיבים (פיתוח)', to: '/dev/design-system'},
    ];
  }

  const current = ROUTE_BREADCRUMBS[pathname];
  if (!current) {
    return [{label: homeLabel, to: '/', isHome: true}];
  }

  const trail: {label: string; to: string; isHome?: boolean}[] = [];
  let cursorPath: string | undefined = pathname;
  while (cursorPath) {
    const cfg: (typeof ROUTE_BREADCRUMBS)[string] | undefined = ROUTE_BREADCRUMBS[cursorPath];
    if (!cfg) break;
    trail.unshift({label: cfg.label, to: cursorPath, isHome: cursorPath === '/'});
    cursorPath = cfg.parent;
  }
  return trail;
}

function getParentFallbackPath(pathname: string): string | null {
  if (pathname === '/') return null;
  if (pathname.startsWith('/equipment/') && pathname !== '/equipment/') {
    return '/equipment';
  }
  return ROUTE_BREADCRUMBS[pathname]?.parent ?? '/';
}

export function AppHeader({onOpenQrScanner}: AppHeaderProps) {
  const navigate = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const {activeUserId, resolvedDark, toggleLightDark} = useTheme();
  const auth = useAppAuth();
  const pathname = useRouterState({select: (s) => s.location.pathname});
  const isAuthenticatedClerk = auth.mode === 'clerk' && auth.principal !== null;
  const {data: users} = useDemoUsers(!isAuthenticatedClerk && auth.mode === 'demo');
  const {data: alerts} = useOperationalAlerts();

  const [mobileNotificationsOpen, setMobileNotificationsOpen] = React.useState(false);
  const [mobileProfileOpen, setMobileProfileOpen] = React.useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  const isDemoMode = resolveDataProviderMode() === 'demo';

  // Collapse mobile search drawer automatically when navigating to another route
  React.useEffect(() => {
    setMobileSearchOpen(false);
  }, [pathname]);

  // Keep mobile header height stable in flow to avoid scroll-driven layout oscillation
  React.useEffect(() => {
    const mainContent = document.getElementById('main-content');
    if (!mainContent) return;

    const onScroll = () => {
      setScrolled(mainContent.scrollTop > 4);
    };

    onScroll();
    mainContent.addEventListener('scroll', onScroll, {passive: true});
    return () => mainContent.removeEventListener('scroll', onScroll);
  }, []);

  const activeUser = React.useMemo(
    () => (isAuthenticatedClerk ? undefined : users?.find((u) => u.userId === activeUserId) ?? users?.[0]),
    [isAuthenticatedClerk, users, activeUserId],
  );

  const displayUserName = isAuthenticatedClerk
    ? auth.principal.fullName
    : activeUser?.fullName ?? 'משתמש הדגמה';
  const displayRoleLabel = isAuthenticatedClerk
    ? ROLE_LABELS[auth.principal.role]
    : activeUser
      ? ROLE_LABELS[activeUser.role]
      : 'מצב הדגמה';

  const userInitials = React.useMemo(
    () => getInitials(isAuthenticatedClerk ? auth.principal.fullName : activeUser?.fullName),
    [isAuthenticatedClerk, auth.principal, activeUser],
  );

  const recentAlerts = React.useMemo(() => (alerts ?? []).slice(0, 5), [alerts]);
  const unreadAlerts = React.useMemo(
    () => (alerts ?? []).filter((a) => a.unread),
    [alerts],
  );

  const breadcrumbs = React.useMemo(() => buildBreadcrumbs(pathname), [pathname]);
  const parentFallback = getParentFallbackPath(pathname);

  const handleBack = () => {
    if (!parentFallback) return;
    if (canGoBack) {
      router.history.back();
    } else {
      void navigate({to: parentFallback});
    }
  };

  return (
    <>
      <header
        data-scrolled={scrolled ? 'true' : 'false'}
        className={cn(
          'no-print sticky top-0 z-[var(--z-header)] flex flex-wrap items-center justify-between gap-x-3 bg-background px-4 transition-[border-color,box-shadow] duration-[var(--duration-default)] lg:min-h-[var(--header-height)] lg:flex-nowrap lg:px-6',
          scrolled
            ? 'border-b border-border/90 shadow-[var(--shadow-header-scrolled)]'
            : 'border-b border-transparent',
        )}
      >
        {/* Row 1 Start (Right in RTL): Mobile back + wordmark / Desktop contextual back + breadcrumbs */}
        <div
          className={cn(
            'order-2 flex min-h-[var(--header-height)] min-w-0 items-center gap-1.5 lg:order-1 lg:min-h-0 lg:gap-2',
            mobileSearchOpen && 'hidden lg:flex',
          )}
        >
          {/* Mobile Contextual Back Button (internal routes only) */}
          {parentFallback ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleBack}
              aria-label="חזרה לעמוד הקודם"
              className="inline-flex h-11 w-11 shrink-0 text-muted-foreground hover:text-foreground lg:hidden"
            >
              <ArrowRight className="h-[var(--icon-header)] w-[var(--icon-header)]" strokeWidth={ICON_STROKE_WIDTH} />
            </Button>
          ) : null}

          {/* Mobile Wordmark */}
          <Link
            to="/"
            className="mech-wordmark text-foreground whitespace-nowrap lg:hidden focus-visible:outline-2 focus-visible:outline-ring rounded-[var(--radius-nav)]"
            aria-label={APP_BRAND_NAME}
          >
            {APP_BRAND_NAME}
          </Link>

          {/* Desktop Contextual Back Button (internal routes only) */}
          {parentFallback ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={handleBack}
                  aria-label="חזרה לעמוד הקודם"
                  className="hidden h-9 w-9 text-muted-foreground hover:text-foreground lg:inline-flex"
                >
                  <ArrowRight className="h-[var(--icon-header)] w-[var(--icon-header)]" strokeWidth={ICON_STROKE_WIDTH} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>חזרה</TooltipContent>
            </Tooltip>
          ) : null}

          {/* Desktop Breadcrumbs (without duplicate Home icon; Home is in the sidebar) */}
          <nav aria-label="נתיב ניווט" className="hidden min-w-0 items-center gap-1 lg:flex">
            {breadcrumbs
              .filter((crumb) => !crumb.isHome)
              .map((crumb, index, list) => {
                const isLast = index === list.length - 1;
                return (
                  <React.Fragment key={crumb.to}>
                    {index > 0 ? (
                      <ChevronLeft
                        className="h-4 w-4 shrink-0 text-muted-foreground/70"
                        strokeWidth={ICON_STROKE_WIDTH}
                        aria-hidden="true"
                      />
                    ) : null}
                    {isLast ? (
                      <span className="truncate text-[length:var(--fs-nav)] font-semibold text-foreground">
                        {crumb.label}
                      </span>
                    ) : (
                      <Link
                        to={crumb.to}
                        className="truncate text-[length:var(--fs-nav)] text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {crumb.label}
                      </Link>
                    )}
                  </React.Fragment>
                );
              })}
          </nav>
        </div>

        {/* Center on lg+ / Expandable single-row search bar on mobile */}
        <div
          data-search-collapsed={mobileSearchOpen ? 'false' : 'true'}
          className={cn(
            'order-3 w-full min-w-0 overflow-visible lg:order-2 lg:flex lg:flex-1 lg:justify-center lg:px-2 lg:py-0',
            mobileSearchOpen ? 'flex min-h-[var(--header-height)] items-center gap-2 py-1.5' : 'hidden lg:flex',
          )}
        >
          <GlobalSearch
            autoFocus={mobileSearchOpen}
            onRequestClose={() => setMobileSearchOpen(false)}
          />
          {mobileSearchOpen ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setMobileSearchOpen(false)}
              aria-label="סגירת חיפוש"
              className="inline-flex h-11 w-11 shrink-0 text-muted-foreground hover:text-foreground lg:hidden"
            >
              <X className="h-[var(--icon-header)] w-[var(--icon-header)]" strokeWidth={ICON_STROKE_WIDTH} />
            </Button>
          ) : null}
        </div>

        {/* Row 1 End (Left in RTL): Action Controls */}
        <div
          className={cn(
            'order-1 flex shrink-0 items-center gap-0.5 sm:gap-1 lg:order-3',
            mobileSearchOpen && 'hidden lg:flex',
          )}
        >
          {/* Mobile Expandable Search Trigger */}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileSearchOpen(true)}
            aria-label="פתיחת חיפוש גלובלי"
            aria-expanded={mobileSearchOpen}
            className="inline-flex h-11 w-11 text-muted-foreground hover:text-foreground lg:hidden"
          >
            <Search className="h-[var(--icon-header)] w-[var(--icon-header)]" strokeWidth={ICON_STROKE_WIDTH} />
          </Button>
          {/* Desktop-only QR Scanner (redundant on mobile where bottom nav has center scan) */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onOpenQrScanner}
                aria-label="סריקת קוד QR"
                className="hidden h-10 w-10 text-muted-foreground hover:text-foreground lg:inline-flex"
              >
                <ScanLine className="h-[var(--icon-header)] w-[var(--icon-header)]" strokeWidth={ICON_STROKE_WIDTH} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>סריקת ציוד (QR)</TooltipContent>
          </Tooltip>

          {/* Desktop-only Tasks Shortcut */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                asChild
                variant="ghost"
                size="icon-sm"
                className="hidden h-10 w-10 text-muted-foreground hover:text-foreground lg:inline-flex"
              >
                <Link to="/tasks" aria-label="משימות">
                  <ListChecks className="h-[var(--icon-header)] w-[var(--icon-header)]" strokeWidth={ICON_STROKE_WIDTH} />
                </Link>
              </Button>
            </TooltipTrigger>
            <TooltipContent>משימות</TooltipContent>
          </Tooltip>

          {/* Desktop Vertical Separator */}
          <Separator orientation="vertical" className="mx-1 hidden h-5 lg:block" />

          {/* Notifications Bell — Desktop Popover / Mobile Bottom Sheet */}
          <div className="hidden lg:inline-flex">
            <Popover>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={
                        unreadAlerts.length > 0
                          ? `התראות (${unreadAlerts.length} שלא נקראו)`
                          : 'התראות'
                      }
                      className="relative h-10 w-10 text-muted-foreground hover:text-foreground"
                    >
                      <Bell className="h-[var(--icon-header)] w-[var(--icon-header)]" strokeWidth={ICON_STROKE_WIDTH} />
                      {unreadAlerts.length > 0 ? (
                        <span
                          aria-hidden="true"
                          className="absolute end-2 top-2 h-2 w-2 rounded-full bg-[var(--status-error)] ring-2 ring-background"
                        />
                      ) : null}
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>התראות</TooltipContent>
              </Tooltip>
              <PopoverContent align="end" className="w-[var(--notifications-max-w)] max-w-[calc(100vw-2rem)] p-0">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <span className="text-[length:var(--fs-table)] font-semibold text-foreground">
                    התראות פעילות
                  </span>
                  <Link
                    to="/notifications"
                    className="text-[length:var(--fs-badge)] font-medium text-[var(--interactive-fg)] hover:underline"
                  >
                    לכל ההתראות
                  </Link>
                </div>
                <div className="divide-y divide-border max-h-80 overflow-y-auto">
                  {recentAlerts.length === 0 ? (
                    <div className="px-4 py-6 text-center text-[length:var(--fs-secondary)] text-muted-foreground">
                      אין התראות פעילות
                    </div>
                  ) : (
                    recentAlerts.map((alert) => (
                      <Link
                        key={alert.alertId}
                        to={alert.targetRoute}
                        className="block px-4 py-3 transition-colors hover:bg-secondary/60"
                      >
                        <div className="text-[length:var(--fs-table)] font-medium text-foreground">
                          {alert.title}
                        </div>
                        <p className="mt-0.5 text-[length:var(--fs-badge)] text-muted-foreground line-clamp-2">
                          {alert.detail}
                        </p>
                      </Link>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileNotificationsOpen(true)}
            aria-label={
              unreadAlerts.length > 0 ? `התראות (${unreadAlerts.length} שלא נקראו)` : 'התראות'
            }
            className="relative h-11 w-11 text-muted-foreground hover:text-foreground lg:hidden"
          >
            <Bell className="h-[var(--icon-header)] w-[var(--icon-header)]" strokeWidth={ICON_STROKE_WIDTH} />
            {unreadAlerts.length > 0 ? (
              <span
                aria-hidden="true"
                className="absolute end-2.5 top-2.5 h-2 w-2 rounded-full bg-[var(--status-error)] ring-2 ring-background"
              />
            ) : null}
          </Button>

          {/* User Avatar — Desktop DropdownMenu / Mobile Bottom Sheet */}
          <div className="hidden lg:inline-flex">
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={`פרופיל משתמש ${userInitials}`}
                      className="group inline-flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring cursor-pointer"
                    >
                      <span
                        aria-hidden="true"
                        className="inline-flex h-[var(--avatar-size)] w-[var(--avatar-size)] items-center justify-center rounded-full border border-border bg-accent text-[length:var(--fs-badge)] font-semibold text-accent-foreground transition-colors group-hover:border-input"
                      >
                        {userInitials}
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>פרופיל</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="truncate">{displayUserName}</div>
                  <div className="text-[length:var(--fs-badge)] font-normal text-muted-foreground">
                    {displayRoleLabel}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/profile">
                    <User className="h-4 w-4 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
                    <span>פרופיל אישי</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/settings/appearance">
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
                  <Link to="/settings">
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
                    <Link to="/login">
                      <LogOut className="h-4 w-4 text-muted-foreground" strokeWidth={ICON_STROKE_WIDTH} />
                      <span>מסך התחברות (הדגמה)</span>
                    </Link>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <button
            type="button"
            onClick={() => setMobileProfileOpen(true)}
            aria-label={`פרופיל משתמש ${userInitials}`}
            className="group inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring cursor-pointer lg:hidden"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-[var(--avatar-size)] w-[var(--avatar-size)] items-center justify-center rounded-full border border-border bg-accent text-[length:var(--fs-badge)] font-semibold text-accent-foreground transition-colors group-hover:border-input"
            >
              {userInitials}
            </span>
          </button>
        </div>
      </header>

      {/* Mobile Notifications Bottom Sheet */}
      <Sheet open={mobileNotificationsOpen} onOpenChange={setMobileNotificationsOpen}>
        <SheetContent side="bottom" className="rounded-t-[var(--radius-sheet-top)]">
          <SheetHeader>
            <SheetTitle>התראות פעילות</SheetTitle>
            <SheetDescription>
              {isDemoMode ? 'עד 5 התראות אחרונות מנתוני ההדגמה.' : 'עד 5 התראות תפעוליות אחרונות.'}
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="p-0 pb-safe-bottom">
            {recentAlerts.length === 0 ? (
              <div className="px-5 py-8 text-center text-[length:var(--fs-secondary)] text-muted-foreground">
                אין התראות פעילות
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {recentAlerts.map((alert) => (
                  <Link
                    key={alert.alertId}
                    to={alert.targetRoute}
                    onClick={() => setMobileNotificationsOpen(false)}
                    className="flex min-h-[48px] flex-col justify-center px-5 py-3 transition-colors hover:bg-secondary/60"
                  >
                    <div className="text-[length:var(--fs-table)] font-medium text-foreground">
                      {alert.title}
                    </div>
                    <p className="mt-0.5 text-[length:var(--fs-badge)] text-muted-foreground">
                      {alert.detail}
                    </p>
                  </Link>
                ))}
              </div>
            )}
            <div className="border-t border-border bg-[var(--surface-footer)] px-5 py-3.5">
              <Button asChild variant="secondary" className="w-full">
                <Link to="/notifications" onClick={() => setMobileNotificationsOpen(false)}>
                  לכל ההתראות
                </Link>
              </Button>
            </div>
          </SheetBody>
        </SheetContent>
      </Sheet>

      {/* Mobile Profile Bottom Sheet (includes Appearance Preferences) */}
      <Sheet open={mobileProfileOpen} onOpenChange={setMobileProfileOpen}>
        <SheetContent side="bottom" className="rounded-t-[var(--radius-sheet-top)]">
          <SheetHeader>
            <SheetTitle>{displayUserName}</SheetTitle>
            <SheetDescription>
              {displayRoleLabel}
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="space-y-0.5 px-3 py-3 pb-safe-bottom">
            <Link
              to="/profile"
              onClick={() => setMobileProfileOpen(false)}
              className="group flex min-h-[48px] items-center gap-3 rounded-[var(--radius-nav)] px-3 text-[length:var(--fs-nav)] font-medium text-foreground transition-colors hover:bg-secondary/70"
            >
              <User
                className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-foreground"
                strokeWidth={ICON_STROKE_WIDTH}
              />
              <span>פרופיל אישי</span>
            </Link>
            <Link
              to="/settings/appearance"
              onClick={() => setMobileProfileOpen(false)}
              className="group flex min-h-[48px] items-center gap-3 rounded-[var(--radius-nav)] px-3 text-[length:var(--fs-nav)] font-medium text-foreground transition-colors hover:bg-secondary/70"
            >
              <Palette
                className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-foreground"
                strokeWidth={ICON_STROKE_WIDTH}
              />
              <span>מראה ותצוגה</span>
            </Link>
            <button
              type="button"
              onClick={toggleLightDark}
              className="group flex min-h-[48px] w-full items-center gap-3 rounded-[var(--radius-nav)] px-3 text-start text-[length:var(--fs-nav)] font-medium text-foreground transition-colors hover:bg-secondary/70 cursor-pointer"
            >
              {resolvedDark ? (
                <Sun
                  className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-foreground"
                  strokeWidth={ICON_STROKE_WIDTH}
                />
              ) : (
                <Moon
                  className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-foreground"
                  strokeWidth={ICON_STROKE_WIDTH}
                />
              )}
              <span>{resolvedDark ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'}</span>
            </button>
            <Link
              to="/settings"
              onClick={() => setMobileProfileOpen(false)}
              className="group flex min-h-[48px] items-center gap-3 rounded-[var(--radius-nav)] px-3 text-[length:var(--fs-nav)] font-medium text-foreground transition-colors hover:bg-secondary/70"
            >
              <Settings
                className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-foreground"
                strokeWidth={ICON_STROKE_WIDTH}
              />
              <span>הגדרות</span>
            </Link>
            <Separator className="my-2 bg-border/80" />
            {isAuthenticatedClerk ? (
              <button
                type="button"
                disabled={auth.isLoggingOut}
                onClick={() => {
                  setMobileProfileOpen(false);
                  void auth.logout();
                }}
                className="group flex min-h-[48px] w-full items-center gap-3 rounded-[var(--radius-nav)] px-3 text-start text-[length:var(--fs-nav)] font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground disabled:opacity-50 cursor-pointer"
              >
                <LogOut
                  className="h-5 w-5 transition-colors group-hover:text-foreground"
                  strokeWidth={ICON_STROKE_WIDTH}
                />
                <span>יציאה מהמערכת</span>
              </button>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileProfileOpen(false)}
                className="group flex min-h-[48px] items-center gap-3 rounded-[var(--radius-nav)] px-3 text-[length:var(--fs-nav)] font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground"
              >
                <LogOut
                  className="h-5 w-5 transition-colors group-hover:text-foreground"
                  strokeWidth={ICON_STROKE_WIDTH}
                />
                <span>מסך התחברות (הדגמה)</span>
              </Link>
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}
