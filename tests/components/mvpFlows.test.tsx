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
  it('renders Preventive Maintenance monthly calendar, opens day details drawer, and keeps AC-DN-01/02 unscheduled', async () => {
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

    // 4–6. Select a deterministic scheduled day (today + 2 = 2026-12-16) and verify drawer opens with its details
    const dayButton = await screen.findByRole('button', {name: /^16 בדצמבר,\s*\d+\s*טיפולים$/});
    await user.click(dayButton);

    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByRole('heading', {name: /16 בדצמבר/})).toBeInTheDocument();
    expect(within(drawer).getByText('שוטפי סירים — קבוצת הדגמה')).toBeInTheDocument();
    expect(within(drawer).getAllByRole('button', {name: 'ביצוע ביקורת'}).length).toBeGreaterThan(0);

    // 7. Close drawer and verify return to the monthly calendar
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', {name: /דצמבר\s*2026/})).toBeInTheDocument();

    // 8. Deterministically verify AC-DN-01 and AC-DN-02 exist as intentionally unscheduled and have no maintenance schedules
    const service = getMechanixDataService();
    const [equipment, schedules] = await Promise.all([
      service.getEquipmentList(),
      service.getMaintenanceSchedules({includeArchived: true}),
    ]);
    for (const eqId of ['AC-DN-01', 'AC-DN-02']) {
      const record = equipment.find((item) => item.eqId === eqId);
      expect(record, `${eqId} must exist in demo equipment fixture`).toBeDefined();
      expect(record?.isUnscheduled).toBe(true);
      expect(schedules.some((sched) => sched.eqId === eqId)).toBe(false);
    }
    expect(screen.queryByText(/AC-DN-01|AC-DN-02/)).not.toBeInTheDocument();
  });

  it('renders Tasks, Corrective Actions, and Return to Service with RBAC separation', async () => {
    const user = userEvent.setup();
    renderAtRoute('/tasks');

    expect(
      await screen.findByRole('heading', {name: 'משימות, פעולות מתקנות והחזרה לשירות'}),
    ).toBeInTheDocument();
    expect(screen.getByText('CA-DEMO-101')).toBeInTheDocument();

    // Default demo user is technician -> cannot approve closure
    expect(screen.getByText(/מדיניות אישור סגירת ליקויים/)).toBeInTheDocument();

    const rtsTab = screen.getByRole('tab', {name: /החזרה לשירות/});
    await user.click(rtsTab);
    expect(await screen.findByText(/כללי החזרה לשירות/)).toBeInTheDocument();
    // Technician can authorize RTS for ML-03 (maintenance) but not DEMO-CMP-02 (down)
    expect(screen.getByText(/המשתמש הפעיל אינו מורשה במצב מושבת/)).toBeInTheDocument();
  });

  it('renders Knowledge Base and displays mandatory parts field', async () => {
    renderAtRoute('/knowledge');

    expect(
      await screen.findByRole('heading', {name: 'מאגר ידע וספר תקלות'}),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/חלקי חילוף \(parts\):/).length).toBeGreaterThan(0);
    expect(screen.getByText(/P-104/)).toBeInTheDocument();
  });

  it('renders Contacts and Annual Vendor Certifications with 45-day default alert window', async () => {
    const user = userEvent.setup();
    renderAtRoute('/contacts');

    expect(
      await screen.findByRole('heading', {name: 'אנשי קשר, ספקים ואישורים שנתיים'}),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', {name: /אישורי ספקים/}));
    expect(await screen.findByLabelText('חלון התראת פקיעה בימים')).toHaveValue(45);
    expect(screen.getByText('VND-2026-3310')).toBeInTheDocument();
    expect(screen.getByText('ממתין לאימות')).toBeInTheDocument();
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
