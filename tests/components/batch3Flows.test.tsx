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

describe('MECHANIX Batch 3 UI Flows & RBAC', () => {
  it('renders all 11 Management Reports with CSV, XLSX, and A4 Print controls', async () => {
    renderAtRoute('/reports');

    expect(
      await screen.findByRole('heading', {name: 'דוחות תחזוקה, כשירות וליקויים'}),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /ייצוא CSV/})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /ייצוא XLSX/})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /הדפסת דוח A4/})).toBeInTheDocument();

    // Key report section titles present
    expect(screen.getByText(/כמויות פיזיות מול רשומות במסד הנתונים/)).toBeInTheDocument();
    expect(screen.getByText(/מלאי ציוד לפי מחלקה/)).toBeInTheDocument();
    expect(screen.getByText(/מלאי ציוד לפי משפחה/)).toBeInTheDocument();
    expect(screen.getByText(/תוכנית תחזוקה חודשית/)).toBeInTheDocument();
    expect(screen.getByText(/תוכנית תחזוקה שנתית/)).toBeInTheDocument();
    expect(screen.getByText(/ביקורות עם ליקויים — בוצעה עם ליקויים/)).toBeInTheDocument();
  });

  it('renders DocumentsPage with honest R2 boundary notice and RBAC controls', async () => {
    renderAtRoute('/documents');

    expect(
      await screen.findByRole('heading', {name: 'מסמכים טכניים ותיקי ציוד'}),
    ).toBeInTheDocument();
    expect(screen.getByText(/תשתית אחסון מוכנה ל־Cloudflare R2/)).toBeInTheDocument();
    // Default technician can add documents
    expect(screen.getByRole('button', {name: 'הוספת מסמך'})).toBeInTheDocument();
    // No seed documents: honest empty state appears
    expect(screen.getByText('לא נמצאו מסמכים טכניים בסינון הנוכחי')).toBeInTheDocument();
  });

  it('enforces Admin-only RBAC on Settings Import and Local Backup sections', async () => {
    // 1. Default user is technician -> Import & Backup sections hidden behind RBAC notice
    const {unmount} = renderAtRoute('/settings');
    expect(
      await screen.findByRole('heading', {name: 'הגדרות וניהול מערכת'}),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/ייבוא נתונים וגיבוי מקומי — הרשאת מנהל מערכת נדרשת/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/ייצוא גיבוי JSON מקומי/)).not.toBeInTheDocument();
    unmount();

    // 2. Switch active Demo user to Admin via ui prefs storage key
    window.localStorage.setItem(
      'mechanix_2_ui_prefs_v1',
      JSON.stringify({currentUserId: 'demo-admin-1', byUser: {}}),
    );
    renderAtRoute('/settings');

    expect(
      await screen.findByRole('heading', {name: 'הגדרות וניהול מערכת'}),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/ייבוא נתונים מבוקר \(Admin בלבד\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/גיבוי ושחזור מקומי \(Admin בלבד\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /ייצוא גיבוי JSON מקומי/})).toBeInTheDocument();
  });

  it('opens printable QR label dialog from Equipment Detail page', async () => {
    const user = userEvent.setup();
    renderAtRoute('/equipment/BZ-EQ-002');

    const qrButton = await screen.findByRole('button', {name: /תווית QR/});
    await user.click(qrButton);

    expect(await screen.findByText(/תווית זיהוי וקוד QR לציוד/)).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /הדפסת תווית/})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /הורדת SVG/})).toBeInTheDocument();
  });
});
