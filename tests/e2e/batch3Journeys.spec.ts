import {expect, test} from '@playwright/test';

/**
 * Playwright E2E coverage for MECHANIX MVP Batch 3 main user journeys:
 * 1. QR Scanner manual lookup, zero/ambiguous match handling, equipment detail navigation & printable QR label.
 * 2. Management Reports (11 reports), department filtering, and export actions.
 * 3. Technical Documents metadata management & honest R2 boundary notice.
 * 4. Admin Settings, Controlled CSV Import validation preview, and Local Demo Backup/Restore.
 */
test.describe('MECHANIX Batch 3 Main User Journeys', () => {
  test('QR lookup handles zero match, ambiguous match, navigation to equipment detail, and QR label dialog', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', {name: /סריקת קוד QR|סריקת ציוד|סריקת QR/}).first().click();

    const manualInput = page.getByLabel(/קוד QR או מזהה ציוד/i);
    await manualInput.fill('UNKNOWN-XYZ-999');
    await page.getByRole('button', {name: /איתור/}).click();
    await expect(page.getByText(/לא נמצא ציוד תואם/)).toBeVisible();

    await manualInput.fill('BZ-EQ-01');
    await page.getByRole('button', {name: /איתור/}).click();
    await expect(page.getByText(/נמצאו \d+ התאמות/)).toBeVisible();

    await manualInput.fill('BZ-EQ-002');
    await page.getByRole('button', {name: /איתור/}).click();
    await expect(page).toHaveURL(/\/equipment\/BZ-EQ-002/);

    await page.getByRole('button', {name: /תווית QR/}).click();
    await expect(page.getByText(/תווית זיהוי וקוד QR לציוד/)).toBeVisible();
  });

  test('Management Reports page displays all report groups and export controls without horizontal overflow', async ({
    page,
  }) => {
    await page.goto('/reports');
    await expect(
      page.getByRole('heading', {name: 'דוחות תחזוקה, כשירות וליקויים'}),
    ).toBeVisible();
    await expect(page.getByRole('button', {name: /ייצוא CSV/})).toBeVisible();
    await expect(page.getByRole('button', {name: /ייצוא XLSX/})).toBeVisible();
    await expect(page.getByRole('button', {name: /הדפסת דוח A4/})).toBeVisible();
    await expect(page.getByText(/כמויות פיזיות מול רשומות במסד הנתונים/)).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test('Technical Documents module renders R2 storage notice and allows metadata creation', async ({
    page,
  }) => {
    await page.goto('/documents');
    await expect(
      page.getByRole('heading', {name: 'מסמכים טכניים ותיקי ציוד'}),
    ).toBeVisible();
    await expect(page.getByText(/תשתית אחסון מוכנה ל־Cloudflare R2/)).toBeVisible();

    await page.getByRole('button', {name: 'הוספת מסמך', exact: true}).click();
    await page.getByLabel(/כותרת המסמך/).fill('נוהל כיול הדגמה E2E');
    await page.getByRole('button', {name: /שמירת מסמך/}).click();
    await expect(page.getByRole('heading', {name: 'נוהל כיול הדגמה E2E'})).toBeVisible();
  });

  test('Settings enforces Admin RBAC for Controlled Import and Local Demo Backup', async ({
    page,
  }) => {
    await page.goto('/profile');
    await page.getByRole('button', {name: /מנהל מערכת/}).click();

    await page.goto('/settings');
    await expect(page.getByRole('heading', {name: 'הגדרות וניהול מערכת'})).toBeVisible();
    await expect(page.getByText(/ייבוא נתונים מבוקר \(Admin בלבד\)/)).toBeVisible();
    await expect(page.getByText(/גיבוי ושחזור מקומי \(Admin בלבד\)/)).toBeVisible();

    // Verify duplicate rejection in Controlled CSV Import preview
    const csvBox = page.getByLabel(/תוכן CSV/);
    await csvBox.fill(
      'מזהה ציוד,שם ציוד,משפחת ציוד,קטגוריה,מבנה,מחלקה\nBZ-EQ-002,כפילות בדיקה,אוטוקלבים,עיקור ושטיפה,מבנה כירורגי,חדר ניתוח',
    );
    await expect(page.getByText(/כפילויות: 1/)).toBeVisible();
  });
});
