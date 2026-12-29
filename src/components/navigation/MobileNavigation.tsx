import * as React from 'react';
import {Link, useRouterState} from '@tanstack/react-router';
import {CalendarDays, ClipboardCheck, House, Layers, Menu, ScanLine} from 'lucide-react';
import {APP_BRAND_NAME} from '@shared/constants/labels';
import {SIDEBAR_NAV_ITEMS} from '@shared/constants/navigation';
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
import {ICON_STROKE_WIDTH, NAV_ICON_MAP} from './navIcons';

export interface MobileNavigationProps {
  readonly onOpenQrScanner: () => void;
}

function isRouteActive(pathname: string, to: string): boolean {
  if (to === '/') return pathname === '/';
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function MobileNavigation({onOpenQrScanner}: MobileNavigationProps) {
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const pathname = useRouterState({select: (s) => s.location.pathname});
  const isDev = import.meta.env.DEV;

  const group1 = SIDEBAR_NAV_ITEMS.filter((i) => i.group === 1);
  const group2 = SIDEBAR_NAV_ITEMS.filter((i) => i.group === 2);
  const group3 = SIDEBAR_NAV_ITEMS.filter((i) => i.group === 3);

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
      {/* Fixed Bottom Navigation: R→L (RTL start→end): בית, טיפולים, סריקה, ביקורות, תפריט */}
      <nav
        aria-label="ניווט תחתון"
        className="no-print pb-safe-bottom fixed inset-x-0 bottom-0 z-[var(--z-header)] border-t border-border bg-card shadow-[var(--shadow-bottom-nav)] lg:hidden"
      >
        <div className="grid h-[var(--bottom-nav-height)] grid-cols-5 items-center px-1">
          <Link
            to="/"
            aria-current={isHomeActive ? 'page' : undefined}
            className={cn(
              'relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav)] text-[12px] leading-tight whitespace-nowrap transition-colors',
              isHomeActive
                ? 'font-semibold text-[var(--sidebar-active-fg)]'
                : 'font-medium text-muted-foreground hover:text-foreground',
            )}
          >
            {isHomeActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2.5px] w-7 rounded-b-full bg-[var(--sidebar-active-indicator)]"
              />
            ) : null}
            <House className="h-[var(--icon-mobile-nav)] w-[var(--icon-mobile-nav)]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>בית</span>
          </Link>

          <Link
            to="/maintenance"
            aria-current={isMaintenanceActive ? 'page' : undefined}
            className={cn(
              'relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav)] text-[12px] leading-tight whitespace-nowrap transition-colors',
              isMaintenanceActive
                ? 'font-semibold text-[var(--sidebar-active-fg)]'
                : 'font-medium text-muted-foreground hover:text-foreground',
            )}
          >
            {isMaintenanceActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2.5px] w-7 rounded-b-full bg-[var(--sidebar-active-indicator)]"
              />
            ) : null}
            <CalendarDays className="h-[var(--icon-mobile-nav)] w-[var(--icon-mobile-nav)]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>טיפולים</span>
          </Link>

          {/* Center Scan Action: 48x48px, radius 14px, primary palette bg, contained in bar */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenQrScanner}
              aria-label="סריקת ציוד"
              className="mech-btn-primary inline-flex h-12 w-12 items-center justify-center rounded-[var(--radius-scan)] text-primary-foreground active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ScanLine className="h-[var(--icon-mobile-nav)] w-[var(--icon-mobile-nav)]" strokeWidth={ICON_STROKE_WIDTH} />
            </button>
          </div>

          <Link
            to="/inspections"
            aria-current={isInspectionsActive ? 'page' : undefined}
            className={cn(
              'relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav)] text-[12px] leading-tight whitespace-nowrap transition-colors',
              isInspectionsActive
                ? 'font-semibold text-[var(--sidebar-active-fg)]'
                : 'font-medium text-muted-foreground hover:text-foreground',
            )}
          >
            {isInspectionsActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2.5px] w-7 rounded-b-full bg-[var(--sidebar-active-indicator)]"
              />
            ) : null}
            <ClipboardCheck className="h-[var(--icon-mobile-nav)] w-[var(--icon-mobile-nav)]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>ביקורות</span>
          </Link>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="פתיחת תפריט ניווט מלא"
            aria-expanded={drawerOpen}
            className={cn(
              'relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav)] text-[12px] leading-tight whitespace-nowrap transition-colors cursor-pointer',
              isMenuActive
                ? 'font-semibold text-[var(--sidebar-active-fg)]'
                : 'font-medium text-muted-foreground hover:text-foreground',
            )}
          >
            {isMenuActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2.5px] w-7 rounded-b-full bg-[var(--sidebar-active-indicator)]"
              />
            ) : null}
            <Menu className="h-[var(--icon-mobile-nav)] w-[var(--icon-mobile-nav)]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>תפריט</span>
          </button>
        </div>
      </nav>

      {/* Mobile Navigation Drawer (right side, max 320px, 48px min items, bottom-anchored settings) */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="start" size="nav" className="bg-sidebar text-sidebar-foreground">
          <SheetHeader className="border-sidebar-border/80">
            <SheetTitle className="mech-wordmark text-foreground">{APP_BRAND_NAME}</SheetTitle>
          </SheetHeader>
          <SheetBody className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-3">
            <nav aria-label="תפריט ניווט נייד" className="flex flex-1 flex-col">
              <div className="space-y-3.5">
                {[
                  {label: 'תפעול', items: group1},
                  {label: 'מידע מקצועי', items: group2},
                ].map(({label, items}, idx) => (
                  <React.Fragment key={label}>
                    {idx > 0 ? <Separator className="bg-sidebar-border/75" /> : null}
                    <div>
                      <div className="mb-2 px-3 text-xs font-medium text-muted-foreground">
                        {label}
                      </div>
                      <ul className="space-y-1">
                        {items.map((item) => {
                          const Icon = NAV_ICON_MAP[item.icon];
                          const active = isRouteActive(pathname, item.to);
                          return (
                            <li key={item.id}>
                              <Link
                                to={item.to}
                                onClick={() => setDrawerOpen(false)}
                                aria-current={active ? 'page' : undefined}
                                className={cn(
                                  'group relative flex min-h-[48px] items-center gap-3 rounded-[var(--radius-nav)] px-3 text-[length:var(--fs-nav)] transition-colors duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                                  active
                                    ? 'bg-[var(--sidebar-active-bg)] font-semibold text-[var(--sidebar-active-fg)]'
                                    : 'bg-transparent font-medium text-sidebar-foreground hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground',
                                )}
                              >
                                {active ? (
                                  <span
                                    aria-hidden="true"
                                    className="absolute inset-y-2.5 start-0 w-[3px] rounded-full bg-[var(--sidebar-active-indicator)]"
                                  />
                                ) : null}
                                <Icon
                                  className={cn(
                                    'h-5 w-5 shrink-0 transition-colors duration-[var(--duration-fast)]',
                                    active
                                      ? 'text-[var(--sidebar-active-fg)]'
                                      : 'text-muted-foreground group-hover:text-foreground',
                                  )}
                                  strokeWidth={ICON_STROKE_WIDTH}
                                />
                                <span>{item.label}</span>
                              </Link>
                              {item.children && item.children.length > 0 ? (
                                <ul className="mt-0.5 space-y-0.5 border-s border-sidebar-border/80 ms-5 ps-3">
                                  {item.children.map((child) => (
                                    <li key={child.id}>
                                      <Link
                                        to={child.to}
                                        search={child.search}
                                        onClick={() => setDrawerOpen(false)}
                                        className="flex min-h-[44px] items-center rounded-[var(--radius-nav)] px-2.5 text-[length:var(--fs-secondary)] font-medium text-muted-foreground transition-colors hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground"
                                      >
                                        {child.label}
                                      </Link>
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </React.Fragment>
                ))}

                {isDev ? (
                  <>
                    <Separator className="bg-sidebar-border/75" />
                    <ul className="space-y-1">
                      <li>
                        <Link
                          to="/dev/design-system"
                          onClick={() => setDrawerOpen(false)}
                          aria-current={isDevRouteActive ? 'page' : undefined}
                          className={cn(
                            'group relative flex min-h-[48px] items-center gap-3 rounded-[var(--radius-nav)] px-3 text-[length:var(--fs-nav)] transition-colors duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                            isDevRouteActive
                              ? 'bg-[var(--sidebar-active-bg)] font-semibold text-[var(--sidebar-active-fg)]'
                              : 'bg-transparent font-medium text-muted-foreground hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground',
                          )}
                        >
                          {isDevRouteActive ? (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-2.5 start-0 w-[3px] rounded-full bg-[var(--sidebar-active-indicator)]"
                            />
                          ) : null}
                          <Layers
                            className={cn(
                              'h-5 w-5 shrink-0 transition-colors duration-[var(--duration-fast)]',
                              isDevRouteActive
                                ? 'text-[var(--sidebar-active-fg)]'
                                : 'text-muted-foreground group-hover:text-foreground',
                            )}
                            strokeWidth={ICON_STROKE_WIDTH}
                          />
                          <span>קטלוג רכיבים (פיתוח)</span>
                        </Link>
                      </li>
                    </ul>
                  </>
                ) : null}
              </div>

              {/* Bottom-anchored Settings */}
              <div className="mt-auto pt-4 pb-safe-bottom">
                <Separator className="mb-3 bg-sidebar-border/75" />
                <div className="mb-2 px-3 text-xs font-medium text-muted-foreground">ניהול</div>
                <ul className="space-y-1">
                  {group3.map((item) => {
                    const Icon = NAV_ICON_MAP[item.icon];
                    const active = isRouteActive(pathname, item.to);
                    return (
                      <li key={item.id}>
                        <Link
                          to={item.to}
                          onClick={() => setDrawerOpen(false)}
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'group relative flex min-h-[48px] items-center gap-3 rounded-[var(--radius-nav)] px-3 text-[length:var(--fs-nav)] transition-colors duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                            active
                              ? 'bg-[var(--sidebar-active-bg)] font-semibold text-[var(--sidebar-active-fg)]'
                              : 'bg-transparent font-medium text-sidebar-foreground hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground',
                          )}
                        >
                          {active ? (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-2.5 start-0 w-[3px] rounded-full bg-[var(--sidebar-active-indicator)]"
                            />
                          ) : null}
                          <Icon
                            className={cn(
                              'h-5 w-5 shrink-0 transition-colors duration-[var(--duration-fast)]',
                              active
                                ? 'text-[var(--sidebar-active-fg)]'
                                : 'text-muted-foreground group-hover:text-foreground',
                            )}
                            strokeWidth={ICON_STROKE_WIDTH}
                          />
                          <span>{item.label}</span>
                        </Link>
                        {item.children && item.children.length > 0 ? (
                          <ul className="mt-0.5 space-y-0.5 border-s border-sidebar-border/80 ms-5 ps-3">
                            {item.children.map((child) => (
                              <li key={child.id}>
                                <Link
                                  to={child.to}
                                  search={child.search}
                                  onClick={() => setDrawerOpen(false)}
                                  className="flex min-h-[44px] items-center rounded-[var(--radius-nav)] px-2.5 text-[length:var(--fs-secondary)] font-medium text-muted-foreground transition-colors hover:bg-[var(--sidebar-hover-bg)] hover:text-foreground"
                                >
                                  {child.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                <PWAInstallButton variant="secondary" size="sm" className="mt-2.5 w-full justify-center" />
              </div>
            </nav>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}
