import type * as React from 'react';

export type LazyPageLoader = () => Promise<{readonly default: React.ComponentType}>;

/**
 * Reusable dynamic import loaders for all lazy routes (Dashboard '/' stays eager).
 * Shared by router.tsx (React.lazy) and navigation/idle preloading.
 */
export const ROUTE_PRELOADERS = {
  '/maintenance': () =>
    import('@/features/maintenance/MaintenancePage').then((m) => ({default: m.MaintenancePage})),
  '/maintenance/specs': () =>
    import('@/features/maintenance/MaintenanceSpecsPage').then((m) => ({
      default: m.MaintenanceSpecsPage,
    })),
  '/tasks': () => import('@/features/tasks/TasksPage').then((m) => ({default: m.TasksPage})),
  '/equipment': () =>
    import('@/features/equipment/EquipmentPage').then((m) => ({default: m.EquipmentPage})),
  '/equipment/$id': () =>
    import('@/features/equipment/EquipmentDetailPage').then((m) => ({
      default: m.EquipmentDetailPage,
    })),
  '/inspections': () =>
    import('@/features/inspections/InspectionPreviewPage').then((m) => ({
      default: m.InspectionPreviewPage,
    })),
  '/knowledge': () =>
    import('@/features/knowledge/KnowledgePage').then((m) => ({default: m.KnowledgePage})),
  '/documents': () =>
    import('@/features/documents/DocumentsPage').then((m) => ({default: m.DocumentsPage})),
  '/contacts': () =>
    import('@/features/contacts/ContactsPage').then((m) => ({default: m.ContactsPage})),
  '/reports': () =>
    import('@/features/reports/ReportsPage').then((m) => ({default: m.ReportsPage})),
  '/settings': () =>
    import('@/features/settings/SettingsPage').then((m) => ({default: m.SettingsPage})),
  '/settings/appearance': () =>
    import('@/features/settings/AppearanceSettingsPage').then((m) => ({
      default: m.AppearanceSettingsPage,
    })),
  '/notifications': () =>
    import('@/features/notifications/NotificationsPage').then((m) => ({
      default: m.NotificationsPage,
    })),
  '/profile': () =>
    import('@/features/settings/ProfilePage').then((m) => ({default: m.ProfilePage})),
  '/login': () => import('@/features/auth/LoginPage').then((m) => ({default: m.LoginPage})),
} as const satisfies Record<string, LazyPageLoader>;

export type PreloadableRoutePath = keyof typeof ROUTE_PRELOADERS;

export const MAIN_IDLE_PRELOAD_PATHS: readonly PreloadableRoutePath[] = [
  '/equipment',
  '/maintenance',
  '/inspections',
  '/tasks',
];

export function createRoutePreloader(loaders: Readonly<Record<string, () => Promise<unknown>>>) {
  const attempted = new Set<string>();

  return function preload(path: string): void {
    const loader = loaders[path];
    if (!loader || attempted.has(path)) {
      return;
    }
    attempted.add(path);
    try {
      void Promise.resolve(loader()).catch(() => undefined);
    } catch {
      // Failed preloads must never break navigation or surface an error.
    }
  };
}

export const preloadRoute = createRoutePreloader(ROUTE_PRELOADERS);

interface IdleWindowLike {
  readonly requestIdleCallback?: (
    callback: () => void,
    options?: {readonly timeout?: number},
  ) => number;
  readonly cancelIdleCallback?: (handle: number) => void;
  readonly setTimeout: (callback: () => void, ms: number) => number;
  readonly clearTimeout: (handle: number) => void;
}

export function scheduleIdlePreload(
  preload: (path: string) => void = preloadRoute,
  paths: readonly string[] = MAIN_IDLE_PRELOAD_PATHS,
  win: IdleWindowLike | undefined = typeof window !== 'undefined' ? window : undefined,
): () => void {
  if (!win) {
    return () => undefined;
  }

  const run = () => {
    for (const path of paths) {
      preload(path);
    }
  };

  if (typeof win.requestIdleCallback === 'function') {
    const idleId = win.requestIdleCallback(run, {timeout: 2000});
    return () => {
      win.cancelIdleCallback?.(idleId);
    };
  }

  const timeoutId = win.setTimeout(run, 1500);
  return () => {
    win.clearTimeout(timeoutId);
  };
}
