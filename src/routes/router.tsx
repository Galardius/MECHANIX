import * as React from 'react';
import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  useRouterState,
} from '@tanstack/react-router';
import {AppShell} from '@/layouts/AppShell';
import {AuthGuard} from '@/components/auth/AuthGuard';
import {sanitizeReturnTo} from '@/services/authClient';
import {EmptyState} from '@/components/feedback/EmptyState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {Button} from '@/components/ui/button';
import {DashboardPage} from '@/features/dashboard/DashboardPage';
import {ROUTE_PRELOADERS} from './preload';

const LazyMaintenancePage = React.lazy(ROUTE_PRELOADERS['/maintenance']);
const LazyMaintenanceSpecsPage = React.lazy(ROUTE_PRELOADERS['/maintenance/specs']);
const LazyTasksPage = React.lazy(ROUTE_PRELOADERS['/tasks']);
const LazyEquipmentPage = React.lazy(ROUTE_PRELOADERS['/equipment']);
const LazyEquipmentDetailPage = React.lazy(ROUTE_PRELOADERS['/equipment/$id']);
const LazyInspectionPreviewPage = React.lazy(ROUTE_PRELOADERS['/inspections']);
const LazyKnowledgePage = React.lazy(ROUTE_PRELOADERS['/knowledge']);
const LazyDocumentsPage = React.lazy(ROUTE_PRELOADERS['/documents']);
const LazyContactsPage = React.lazy(ROUTE_PRELOADERS['/contacts']);
const LazyReportsPage = React.lazy(ROUTE_PRELOADERS['/reports']);
const LazySettingsPage = React.lazy(ROUTE_PRELOADERS['/settings']);
const LazyAppearanceSettingsPage = React.lazy(ROUTE_PRELOADERS['/settings/appearance']);
const LazyNotificationsPage = React.lazy(ROUTE_PRELOADERS['/notifications']);
const LazyProfilePage = React.lazy(ROUTE_PRELOADERS['/profile']);
const LazyLoginPage = React.lazy(ROUTE_PRELOADERS['/login']);

function withRouteSuspense(element: React.ReactNode) {
  return <React.Suspense fallback={<LoadingState rows={4} />}>{element}</React.Suspense>;
}

// Tree-shaken out of production builds via import.meta.env.DEV guard
const LazyDesignSystemPreview = import.meta.env.DEV
  ? React.lazy(() =>
      import('@/features/dev/DesignSystemPreviewPage').then((m) => ({
        default: m.DesignSystemPreviewPage,
      })),
    )
  : null;

function NotFoundPage() {
  return (
    <div className="py-12">
      <EmptyState
        title="העמוד לא נמצא"
        description="הנתיב שביקשתם אינו קיים במערכת."
        action={
          <Button asChild variant="secondary" size="sm">
            <Link to="/">חזרה לדף הבית</Link>
          </Button>
        }
      />
    </div>
  );
}

function RootLayout() {
  const pathname = useRouterState({select: (s) => s.location.pathname});
  if (pathname === '/login') {
    return <Outlet />;
  }
  return (
    <AuthGuard>
      <AppShell>
        <Outlet />
      </AppShell>
    </AuthGuard>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
});

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: DashboardPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: (search: Record<string, unknown>): {returnTo?: string} => {
    const raw = typeof search.returnTo === 'string' ? search.returnTo : undefined;
    if (!raw) return {};
    const sanitized = sanitizeReturnTo(raw);
    return sanitized !== '/' ? {returnTo: sanitized} : {};
  },
  component: () => withRouteSuspense(<LazyLoginPage />),
});

const maintenanceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/maintenance',
  component: () => withRouteSuspense(<LazyMaintenancePage />),
});

const maintenanceSpecsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/maintenance/specs',
  component: () => withRouteSuspense(<LazyMaintenanceSpecsPage />),
});

const inspectionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/inspections',
  component: () => withRouteSuspense(<LazyInspectionPreviewPage />),
});

const tasksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tasks',
  component: () => withRouteSuspense(<LazyTasksPage />),
});

const equipmentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/equipment',
  component: () => withRouteSuspense(<LazyEquipmentPage />),
});

const equipmentDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/equipment/$id',
  component: () => withRouteSuspense(<LazyEquipmentDetailPage />),
});

const knowledgeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/knowledge',
  component: () => withRouteSuspense(<LazyKnowledgePage />),
});

const documentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/documents',
  component: () => withRouteSuspense(<LazyDocumentsPage />),
});

const contactsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/contacts',
  component: () => withRouteSuspense(<LazyContactsPage />),
});

const reportsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reports',
  component: () => withRouteSuspense(<LazyReportsPage />),
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: () => withRouteSuspense(<LazySettingsPage />),
});

const appearanceSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/appearance',
  component: () => withRouteSuspense(<LazyAppearanceSettingsPage />),
});

const notificationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/notifications',
  component: () => withRouteSuspense(<LazyNotificationsPage />),
});

const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/profile',
  component: () => withRouteSuspense(<LazyProfilePage />),
});

const baseRoutes = [
  dashboardRoute,
  loginRoute,
  maintenanceRoute,
  maintenanceSpecsRoute,
  inspectionsRoute,
  tasksRoute,
  equipmentRoute,
  equipmentDetailRoute,
  knowledgeRoute,
  documentsRoute,
  contactsRoute,
  reportsRoute,
  settingsRoute,
  appearanceSettingsRoute,
  notificationsRoute,
  profileRoute,
] as const;

const devRoutes =
  import.meta.env.DEV && LazyDesignSystemPreview
    ? [
        createRoute({
          getParentRoute: () => rootRoute,
          path: '/dev/design-system',
          component: () => withRouteSuspense(<LazyDesignSystemPreview />),
        }),
      ]
    : [];

const routeTree = rootRoute.addChildren([...baseRoutes, ...devRoutes]);

export function createAppRouter() {
  return createRouter({
    routeTree,
    defaultPreload: 'intent',
  });
}

export const router = createAppRouter();

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
