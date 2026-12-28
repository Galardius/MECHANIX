import {afterEach, describe, expect, it} from 'vitest';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {RouterProvider, createMemoryHistory, createRouter} from '@tanstack/react-router';
import {AppProviders, createAppQueryClient} from '@/app/providers/AppProviders';
import {router as baseRouter} from '@/routes/router';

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
  window.localStorage.clear();
});

describe('MECHANIX independent Demo MVP modules', () => {
  it('renders Preventive Maintenance schedule, switches to annual matrix, and keeps AC-DN-01/02 unscheduled', async () => {
    const user = userEvent.setup();
    renderAtRoute('/maintenance');

    expect(
      await screen.findByRole('heading', {name: 'לוח טיפולים ותחזוקה מונעת'}),
    ).toBeInTheDocument();
    expect(screen.getByText(/ציוד לא מתוזמן במכוון/)).toBeInTheDocument();
    expect(screen.getByText(/AC-DN-01/)).toBeInTheDocument();
    expect(screen.getByText(/AC-DN-02/)).toBeInTheDocument();

    const annualTab = screen.getByRole('tab', {name: /מטריצה שנתית/});
    await user.click(annualTab);
    expect(await screen.findByText(/פריסת טיפולים שנתית/)).toBeInTheDocument();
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
