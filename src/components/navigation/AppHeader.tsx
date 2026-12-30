import * as React from 'react';
import {Link, useCanGoBack, useNavigate, useRouter, useRouterState} from '@tanstack/react-router';
import {ArrowRight, Bell, ChevronLeft, Search, X} from 'lucide-react';
import {APP_BRAND_NAME} from '@shared/constants/labels';
import {ROUTE_BREADCRUMBS} from '@shared/constants/navigation';
import {useOperationalAlerts} from '@/hooks/useDemoData';
import {cn} from '@/lib/utils';
import {Button} from '@/components/ui/button';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover';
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

export function AppHeader() {
  const navigate = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const pathname = useRouterState({select: (s) => s.location.pathname});
  const {data: alerts} = useOperationalAlerts();

  const [mobileNotificationsOpen, setMobileNotificationsOpen] = React.useState(false);
  const [mobileSearchPath, setMobileSearchPath] = React.useState<string | null>(null);
  const [scrolled, setScrolled] = React.useState(false);
  const mobileSearchOpen = mobileSearchPath === pathname;

  React.useEffect(() => {
    const mainContent = document.getElementById('main-content');
    if (!mainContent) return;

    const onScroll = () => {
      setScrolled(mainContent.scrollTop > 6);
    };

    onScroll();
    mainContent.addEventListener('scroll', onScroll, {passive: true});
    return () => mainContent.removeEventListener('scroll', onScroll);
  }, []);

  const recentAlerts = React.useMemo(() => (alerts ?? []).slice(0, 5), [alerts]);
  const unreadAlerts = React.useMemo(
    () => (alerts ?? []).filter((a) => a.unread),
    [alerts],
  );

  const breadcrumbs = React.useMemo(() => buildBreadcrumbs(pathname), [pathname]);
  const innerBreadcrumbs = React.useMemo(
    () => breadcrumbs.filter((crumb) => !crumb.isHome),
    [breadcrumbs],
  );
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
        dir="rtl"
        data-scrolled={scrolled ? 'true' : 'false'}
        className={cn(
          'no-print sticky top-0 z-[var(--z-header)] flex min-h-[var(--header-height)] items-center justify-between gap-2.5 px-3 transition-[background-color,backdrop-filter] duration-[var(--duration-default)] lg:gap-3 lg:bg-transparent lg:backdrop-blur-none lg:px-6',
          scrolled ? 'bg-background/80 backdrop-blur-md lg:bg-transparent' : 'bg-transparent',
        )}
      >
        {/* Start (Right in RTL): Mobile Back + Brand / Desktop Floating Back + Breadcrumbs */}
        <div
          className={cn(
            'flex min-w-0 items-center gap-2',
            mobileSearchOpen && 'hidden lg:flex',
          )}
        >
          {/* Mobile Contextual Back Button */}
          {parentFallback ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleBack}
              aria-label="חזרה לעמוד הקודם"
              className="mech-floating-btn inline-flex h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground lg:hidden"
            >
              <ArrowRight
                className="h-4 w-4"
                strokeWidth={ICON_STROKE_WIDTH}
              />
            </Button>
          ) : null}

          {/* Mobile Brand Wordmark */}
          <Link
            to="/"
            className="mech-wordmark rounded-[var(--radius-nav)] whitespace-nowrap text-foreground focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
            aria-label={APP_BRAND_NAME}
          >
            {APP_BRAND_NAME}
          </Link>

          {/* Desktop Floating Contextual Back + Breadcrumbs (inner pages only) */}
          {parentFallback ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={handleBack}
                  aria-label="חזרה לעמוד הקודם"
                  className="mech-floating-btn hidden h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground lg:inline-flex"
                >
                  <ArrowRight className="h-4 w-4" strokeWidth={ICON_STROKE_WIDTH} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>חזרה</TooltipContent>
            </Tooltip>
          ) : null}

          {innerBreadcrumbs.length > 0 ? (
            <nav
              aria-label="נתיב ניווט"
              className="mech-floating-btn hidden min-w-0 items-center gap-1 rounded-full px-3.5 py-1.5 lg:flex"
            >
              {innerBreadcrumbs.map((crumb, index, list) => {
                const isLast = index === list.length - 1;
                return (
                  <React.Fragment key={crumb.to}>
                    {index > 0 ? (
                      <ChevronLeft
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70"
                        strokeWidth={ICON_STROKE_WIDTH}
                        aria-hidden="true"
                      />
                    ) : null}
                    {isLast ? (
                      <span className="truncate text-[13px] font-semibold text-foreground">
                        {crumb.label}
                      </span>
                    ) : (
                      <Link
                        to={crumb.to}
                        className="truncate text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {crumb.label}
                      </Link>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          ) : null}
        </div>

        {/* Center: Compact Floating Pill Search (Desktop always visible / Mobile expandable) */}
        <div
          data-search-collapsed={mobileSearchOpen ? 'false' : 'true'}
          className={cn(
            'min-w-0 overflow-visible lg:flex lg:flex-1 lg:justify-center lg:px-2',
            mobileSearchOpen ? 'flex w-full flex-1 items-center gap-2' : 'hidden lg:flex',
          )}
        >
          <GlobalSearch
            focusInput={mobileSearchOpen}
            onRequestClose={() => setMobileSearchPath(null)}
          />
          {mobileSearchOpen ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setMobileSearchPath(null)}
              aria-label="סגירת חיפוש"
              className="inline-flex h-10 w-10 shrink-0 rounded-full border-0 bg-transparent text-foreground/75 shadow-none hover:bg-secondary/65 hover:text-foreground lg:hidden"
            >
              <X className="h-4 w-4" strokeWidth={ICON_STROKE_WIDTH} />
            </Button>
          ) : null}
        </div>

        {/* End (Left in RTL): Desktop ONLY Floating Bell / Mobile Search Trigger + Floating Bell */}
        <div
          className={cn(
            'flex shrink-0 items-center gap-1.5',
            mobileSearchOpen && 'hidden lg:flex',
          )}
        >
          {/* Mobile Expandable Search Trigger */}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileSearchPath(pathname)}
            aria-label="פתיחת חיפוש גלובלי"
            aria-expanded={mobileSearchOpen}
            className="inline-flex h-10 w-10 rounded-full border-0 bg-transparent text-foreground/80 shadow-none transition-colors hover:bg-secondary/65 hover:text-foreground lg:hidden"
          >
            <Search className="h-[19px] w-[19px]" strokeWidth={ICON_STROKE_WIDTH} />
          </Button>

          {/* Desktop Floating Bell Popover (sole element in top-left corner) */}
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
                      className="relative h-9 w-9 rounded-full border-0 bg-transparent text-foreground/80 shadow-none transition-colors hover:bg-secondary/65 hover:text-foreground"
                    >
                      <Bell className="h-[19px] w-[19px]" strokeWidth={ICON_STROKE_WIDTH} />
                      {unreadAlerts.length > 0 ? (
                        <span
                          aria-hidden="true"
                          className="mech-unread-dot absolute end-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--status-error)] ring-2 ring-background"
                        />
                      ) : null}
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>התראות</TooltipContent>
              </Tooltip>
              <PopoverContent
                align="end"
                className="w-[var(--notifications-max-w)] max-w-[calc(100vw-2rem)] overflow-hidden p-0"
              >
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
                <div className="mech-scroll-region max-h-80 overflow-y-auto">
                  <div className="divide-y divide-border">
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
                          <p className="mt-0.5 line-clamp-2 text-[length:var(--fs-badge)] text-muted-foreground">
                            {alert.detail}
                          </p>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Mobile Floating Bell Button */}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileNotificationsOpen(true)}
            aria-label={
              unreadAlerts.length > 0 ? `התראות (${unreadAlerts.length} שלא נקראו)` : 'התראות'
            }
            className="relative h-10 w-10 rounded-full border-0 bg-transparent text-foreground/80 shadow-none transition-colors hover:bg-secondary/65 hover:text-foreground lg:hidden"
          >
            <Bell className="h-[19px] w-[19px]" strokeWidth={ICON_STROKE_WIDTH} />
            {unreadAlerts.length > 0 ? (
              <span
                aria-hidden="true"
                className="mech-unread-dot absolute end-2 top-2 h-2 w-2 rounded-full bg-[var(--status-error)] ring-2 ring-background"
              />
            ) : null}
          </Button>
        </div>
      </header>

      {/* Mobile Notifications Bottom Sheet */}
      <Sheet open={mobileNotificationsOpen} onOpenChange={setMobileNotificationsOpen}>
        <SheetContent side="bottom" className="rounded-t-[var(--radius-sheet-top)]">
          <SheetHeader>
            <SheetTitle>התראות פעילות</SheetTitle>
            <SheetDescription>עד 5 התראות אחרונות.</SheetDescription>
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
    </>
  );
}
