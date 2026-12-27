import * as React from 'react';
import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  useRouterState,
} from '@tanstack/react-router';
import {BarChart3, BookOpen, Calendar, ListChecks, Users} from 'lucide-react';
import {AppShell} from '@/layouts/AppShell';
import {AuthGuard} from '@/components/auth/AuthGuard';
import {sanitizeReturnTo} from '@/services/authClient';
import {ModulePlaceholderPage} from '@/components/common/ModulePlaceholderPage';
import {EmptyState} from '@/components/feedback/EmptyState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {Button} from '@/components/ui/button';
import {DashboardPage} from '@/features/dashboard/DashboardPage';

const LazyEquipmentPage = React.lazy(() =>
  import('@/features/equipment/EquipmentPage').then((m) => ({default: m.EquipmentPage})),
);
const LazyEquipmentDetailPage = React.lazy(() =>
  import('@/features/equipment/EquipmentDetailPage').then((m) => ({
    default: m.EquipmentDetailPage,
  })),
);
const LazyInspectionPreviewPage = React.lazy(() =>
  import('@/features/inspections/InspectionPreviewPage').then((m) => ({
    default: m.InspectionPreviewPage,
  })),
);
const LazySettingsPage = React.lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({default: m.SettingsPage})),
);
const LazyAppearanceSettingsPage = React.lazy(() =>
  import('@/features/settings/AppearanceSettingsPage').then((m) => ({
    default: m.AppearanceSettingsPage,
  })),
);
const LazyNotificationsPage = React.lazy(() =>
  import('@/features/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
);
const LazyProfilePage = React.lazy(() =>
  import('@/features/settings/ProfilePage').then((m) => ({default: m.ProfilePage})),
);
const LazyLoginPage = React.lazy(() =>
  import('@/features/auth/LoginPage').then((m) => ({default: m.LoginPage})),
);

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
  component: () => (
    <ModulePlaceholderPage
      title="לוח טיפולים"
      icon={Calendar}
      plannedStage="שלב 4"
      description="לוח הטיפולים החודשי והשנתי (כולל תדירויות, גורם חוץ והדפסת A4 לרוחב) ייבנה בשלב העברת הנתונים המלאה."
    />
  ),
});

const inspectionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/inspections',
  component: () => withRouteSuspense(<LazyInspectionPreviewPage />),
});

const tasksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tasks',
  component: () => (
    <ModulePlaceholderPage
      title="משימות"
      icon={ListChecks}
      plannedStage="שלב 5"
      description="ניהול משימות טיפול מתקן (Corrective Actions), אישור סגירה מורשה והחזרה לשירות ייבנה בשלב הביקורות והמשימות."
    />
  ),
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
  component: () => (
    <ModulePlaceholderPage
      title="מאגר ידע"
      icon={BookOpen}
      plannedStage="שלב 6"
      description="ספר תקלות (כולל שדה parts לחלקי חילוף), מדריכים ומסמכים טכניים ייבנו בשלב 6."
    />
  ),
});

const contactsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/contacts',
  component: () => (
    <ModulePlaceholderPage
      title="אנשי קשר"
      icon={Users}
      plannedStage="שלב 6"
      description="אלפון מחלקות, ספקים, חוזים ואישורים שנתיים (חלון התראה 45 יום) ייבנו בשלב 6."
    />
  ),
});

const reportsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reports',
  component: () => (
    <ModulePlaceholderPage
      title="דוחות"
      icon={BarChart3}
      plannedStage="שלב 6"
      description="דוחות תחזוקה, ביקורות וליקויים לפי תקופה ויחידה ייבנו לאחר חיבור מודולי הליבה."
    />
  ),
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
  inspectionsRoute,
  tasksRoute,
  equipmentRoute,
  equipmentDetailRoute,
  knowledgeRoute,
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
