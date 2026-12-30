import {afterEach, describe, expect, it, vi} from 'vitest';
import {render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {RouterProvider, createMemoryHistory, createRouter} from '@tanstack/react-router';
import {AppProviders, createAppQueryClient} from '@/app/providers/AppProviders';
import {router as baseRouter} from '@/routes/router';
import {getMechanixDataService} from '@/services/providerFactory';

function renderAtRoute(initialPath: string) {
  const history = createMemoryHistory({initialEntries: [initialPath]});
  const testRouter = createRouter({
    routeTree: baseRouter.routeTree,
    history,
  });
  const queryClient = createAppQueryClient();

  return render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={testRouter} />
    </AppProviders>,
  );
}

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
});

describe('MECHANIX independent Demo MVP modules', () => {
  it('renders Preventive Maintenance monthly calendar, opens day details drawer, and keeps unscheduled equipment unscheduled', {timeout: 15000}, async () => {
    vi.useFakeTimers({toFake: ['Date']});
    vi.setSystemTime(new Date('2026-12-14T10:00:00.000Z'));

    const user = userEvent.setup();
    renderAtRoute('/maintenance');

    // 1–3. Route renders, heading and monthly calendar are visible (deterministic Dec 2026)
    expect(
      await screen.findByRole(
        'heading',
        {name: 'לוח טיפולים ותחזוקה מונעת'},
        {timeout: 5000},
      ),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', {name: /דצמבר\s*2026/})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'חודש קודם'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'חודש הבא'})).toBeInTheDocument();

    // 4–6. Select a scheduled day in Dec 2026 and verify the day drawer opens.
    // Seed schedules anchor on their planned next due date, so occurrences
    // spread across plan days instead of clustering on the seeding day.
    const dayButtons = await screen.findAllByRole(
      'button',
      {name: /^\d+ בדצמבר,\s*\d+\s*טיפולים$/},
      {timeout: 5000},
    );
    expect(dayButtons.length).toBeGreaterThan(1);
    await user.click(dayButtons[0]!);

    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByRole('heading', {name: /בדצמבר/})).toBeInTheDocument();
    expect(within(drawer).getAllByText(/טיפולים/).length).toBeGreaterThan(0);
    expect(within(drawer).getAllByRole('button', {name: 'ביצוע ביקורת'}).length).toBeGreaterThan(0);

    // 7. Close drawer and verify return to the monthly calendar
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', {name: /דצמבר\s*2026/})).toBeInTheDocument();

    // 8. Deterministically verify mapped-but-unscheduled equipment has no maintenance schedules
    const service = getMechanixDataService();
    const [equipment, schedules] = await Promise.all([
      service.getEquipmentList(),
      service.getMaintenanceSchedules({includeArchived: true}),
    ]);
    for (const eqId of ['BZ-EQ-009', 'BZ-EQ-113']) {
      const record = equipment.find((item) => item.eqId === eqId);
      expect(record, `${eqId} must exist in demo equipment fixture`).toBeDefined();
      expect(record?.isUnscheduled).toBe(true);
      expect(schedules.some((sched) => sched.eqId === eqId)).toBe(false);
    }
    expect(screen.queryByText(/BZ-EQ-009|BZ-EQ-113/)).not.toBeInTheDocument();
  });

  it('renders Tasks, Corrective Actions, and Return to Service with RBAC separation', async () => {
    const user = userEvent.setup();
    renderAtRoute('/tasks');

    expect(
      await screen.findByRole('heading', {name: 'משימות, פעולות מתקנות והחזרה לשירות'}),
    ).toBeInTheDocument();
    // No seed corrective actions in the real catalog: honest empty state
    expect(screen.getByText('אין פעולות מתקנות להצגה')).toBeInTheDocument();

    // Default demo user is technician -> cannot approve closure
    expect(screen.getByText(/מדיניות אישור סגירת ליקויים/)).toBeInTheDocument();

    const rtsTab = screen.getByRole('tab', {name: /החזרה לשירות/});
    await user.click(rtsTab);
    expect(await screen.findByText(/כללי החזרה לשירות/)).toBeInTheDocument();
    // All catalog equipment is active: nothing waits for return to service
    expect(screen.getByText('אין כרגע ציוד הממתין להחזרה לשירות')).toBeInTheDocument();
  });

  it('renders Knowledge Base and displays mandatory parts field', async () => {
    renderAtRoute('/knowledge');

    expect(
      await screen.findByRole('heading', {name: 'מאגר ידע וספר תקלות'}),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/חלקי חילוף \(parts\):/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/SPEC-\d+/).length).toBeGreaterThan(0);
  });

  it('renders Contacts and Annual Vendor Certifications with 45-day default alert window', async () => {
    const user = userEvent.setup();
    renderAtRoute('/contacts');

    expect(
      await screen.findByRole('heading', {name: 'אנשי קשר, ספקים ואישורים שנתיים'}),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', {name: /אישורי ספקים/}));
    expect(await screen.findByLabelText('חלון התראת פקיעה בימים')).toHaveValue(45);
    // No seed vendor certificates: honest empty state, nothing auto-verified
    expect(screen.getByText('לא נמצאו אישורי ספקים להצגה')).toBeInTheDocument();
  });

  it('renders Reports with live KPI summaries and export controls', async () => {
    renderAtRoute('/reports');

    expect(
      await screen.findByRole('heading', {name: 'דוחות תחזוקה, כשירות וליקויים'}),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /ייצוא CSV/})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /הדפסת דוח A4/})).toBeInTheDocument();
  });
});
