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
import {ModulePlaceholderPage} from '@/components/common/ModulePlaceholderPage';
import {EmptyState} from '@/components/feedback/EmptyState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {Button} from '@/components/ui/button';
import {DashboardPage} from '@/features/dashboard/DashboardPage';
import {EquipmentPage} from '@/features/equipment/EquipmentPage';
import {EquipmentDetailPage} from '@/features/equipment/EquipmentDetailPage';
import {InspectionPreviewPage} from '@/features/inspections/InspectionPreviewPage';
import {SettingsPage} from '@/features/settings/SettingsPage';
import {AppearanceSettingsPage} from '@/features/settings/AppearanceSettingsPage';
import {NotificationsPage} from '@/features/notifications/NotificationsPage';
import {ProfilePage} from '@/features/settings/ProfilePage';
import {LoginPage} from '@/features/auth/LoginPage';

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
    <AppShell>
      <Outlet />
    </AppShell>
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
  component: LoginPage,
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
  component: InspectionPreviewPage,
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
  component: EquipmentPage,
});

const equipmentDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/equipment/$id',
  component: EquipmentDetailPage,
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
  component: SettingsPage,
});

const appearanceSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/appearance',
  component: AppearanceSettingsPage,
});

const notificationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/notifications',
  component: NotificationsPage,
});

const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/profile',
  component: ProfilePage,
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
          component: () => (
            <React.Suspense fallback={<LoadingState rows={4} />}>
              <LazyDesignSystemPreview />
            </React.Suspense>
          ),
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
