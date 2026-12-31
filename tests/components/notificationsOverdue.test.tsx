import {describe, expect, it, vi} from 'vitest';
import {render, screen} from '@testing-library/react';
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router';
import {addCalendarDaysIso, getTodayIso} from '@shared/domain/clock';
import type {MaintenanceScheduleRecord} from '@shared/types/domain';
import {NotificationsPage} from '@/features/notifications/NotificationsPage';

const mockState = vi.hoisted(() => ({
  schedules: [] as readonly MaintenanceScheduleRecord[],
}));

function buildHooksMock() {
  return {
    useOperationalAlerts: () => ({data: [], isLoading: false, isError: false, refetch: vi.fn()}),
    useVendorCertificates: () => ({data: {items: [], alertWindowDays: 45}}),
    useNotificationPreferences: () => ({
      data: {
        overdueMaintenanceAlerts: true,
        inspectionDeficiencyAlerts: true,
        certificateExpiryAlerts: true,
        returnToServiceNotifications: true,
      },
    }),
    useInvalidateDemoOperationalData: () => vi.fn(),
    useMaintenanceSchedules: () => ({data: mockState.schedules}),
  };
}

vi.mock('@/hooks/useMechanixData', () => buildHooksMock());
vi.mock('@/hooks/useMechanixData', () => buildHooksMock());

function buildSchedule(nextDueIso: string): MaintenanceScheduleRecord {
  return {
    schedId: 'sched-overdue-1',
    eqId: 'BZ-EQ-001',
    eqName: 'מזגן חדר ניתוח',
    department: 'חדרי ניתוח',
    building: 'בניין ראשי',
    title: 'ביקורת תקופתית',
    frequency: 'monthly',
    policy: 'fixed_calendar',
    isExternalVendor: false,
    anchorIso: '2026-01-01',
    nextDueIso,
  };
}

function renderNotificationsPage() {
  const rootRoute = createRootRoute({component: () => <NotificationsPage />});
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({initialEntries: ['/']}),
  });
  return render(<RouterProvider router={router} />);
}

describe('NotificationsPage — overdue inspections section', () => {
  it('shows an inspection whose due date has passed', async () => {
    mockState.schedules = [buildSchedule(addCalendarDaysIso(getTodayIso(), -5))];
    renderNotificationsPage();

    expect(await screen.findByText(/ביקורות שלא בוצעו בזמן \(1\)/)).toBeInTheDocument();
    expect(screen.getByText('מזגן חדר ניתוח')).toBeInTheDocument();
    expect(screen.getByText(/באיחור של 5 ימים/)).toBeInTheDocument();
    expect(screen.queryByText('אין התראות פעילות')).not.toBeInTheDocument();
  });

  it('hides the section when the next inspection is in the future', async () => {
    mockState.schedules = [buildSchedule(addCalendarDaysIso(getTodayIso(), 30))];
    renderNotificationsPage();

    expect(await screen.findByText('אין התראות פעילות')).toBeInTheDocument();
    expect(screen.queryByText(/ביקורות שלא בוצעו בזמן/)).not.toBeInTheDocument();
  });
});
