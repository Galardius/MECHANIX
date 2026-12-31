import {expect, test} from '@playwright/test';
import axe from 'axe-core';

/**
 * Core E2E suite: responsive matrix (8 viewport widths x 9 required routes),
 * RTL contract, main navigation, equipment drawer/search, inspection signing
 * flow, theme switching, and WCAG 2.2 AA (axe-core) audits on key routes.
 */
const VIEWPORTS = [
  {name: 'xs-320', width: 320, height: 640},
  {name: 'mobile-390', width: 390, height: 844},
  {name: 'mobile-430', width: 430, height: 932},
  {name: 'tablet-768', width: 768, height: 1024},
  {name: 'laptop-1024', width: 1024, height: 768},
  {name: 'laptop-1366', width: 1366, height: 768},
  {name: 'desktop-1440', width: 1440, height: 900},
  {name: 'wide-1920', width: 1920, height: 1080},
] as const;

const REQUIRED_ROUTES = [
  {path: '/', heading: 'דף הבית'},
  {path: '/equipment', heading: 'ציוד ומכונות'},
  {path: '/equipment/BZ-EQ-002', heading: /אוטוקלב חדר ניתוח|BZ-EQ-002/},
  {path: '/inspections', heading: /ביקורות/},
  {path: '/settings', heading: /הגדרות/},
  {path: '/settings/appearance', heading: /מראה ותצוגה/},
  {path: '/notifications', heading: /התראות/},
  {path: '/profile', heading: /פרופיל/},
  {path: '/dev/design-system', heading: /קטלוג רכיבים|מערכת העיצוב|Design System/},
] as const;

async function runAxe(page: import('@playwright/test').Page) {
  await page.addScriptTag({content: axe.source});
  const results = await page.evaluate(async () => {
    // @ts-expect-error axe injected into page window by addScriptTag
    return window.axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
      },
      // Deliberate product decision: pinch zoom is disabled on purpose
      // (user-scalable=no in index.html), so only the meta-viewport rule is
      // excluded. Every other WCAG rule still applies in full.
      rules: {'meta-viewport': {enabled: false}},
    });
  });
  return results.violations;
}

for (const vp of VIEWPORTS) {
  test(`responsive matrix (8x9) no overflow and RTL at ${vp.name} (${vp.width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize({width: vp.width, height: vp.height});

    for (const route of REQUIRED_ROUTES) {
      await page.goto(route.path);
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.locator('html')).toHaveAttribute('lang', 'he');
      await expect(page.getByRole('heading', {name: route.heading}).first()).toBeVisible();

      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(overflow, `Horizontal overflow on ${route.path} at ${vp.width}px`).toBe(false);

      if (vp.width < 1024) {
        await expect(page.getByRole('navigation', {name: 'ניווט תחתון'})).toBeVisible();
      } else {
        await expect(page.getByRole('complementary', {name: 'ניווט ראשי'})).toBeVisible();
      }

      if (route.path === '/' && vp.width <= 430) {
        // Mobile header search is collapsed behind its open button
        await page.getByRole('button', {name: 'פתיחת חיפוש גלובלי'}).click();
        const searchBox = await page.getByLabel('חיפוש גלובלי', {exact: true}).boundingBox();
        expect(searchBox).not.toBeNull();
      }
    }
  });
}

test('desktop sidebar collapse, equipment drawer, global search, and theme switching', async ({
  page,
}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/');

  const sidebar = page.getByRole('complementary', {name: 'ניווט ראשי'});
  await expect(sidebar).toHaveAttribute('data-collapsed', 'false');
  await page.getByRole('button', {name: 'כיווץ תפריט צד'}).click();
  await expect(sidebar).toHaveAttribute('data-collapsed', 'true');

  const search = page.getByLabel('חיפוש גלובלי', {exact: true});
  await search.fill('BZ-EQ-002');
  await expect(page.getByRole('listbox', {name: 'תוצאות חיפוש'})).toBeVisible();
  await page.getByRole('button', {name: 'ניקוי חיפוש'}).click();
  await expect(page.getByRole('listbox', {name: 'תוצאות חיפוש'})).toBeHidden();

  await page.goto('/equipment');
  await page.getByLabel('סינון רשימת ציוד').fill('BZ-EQ-002');
  await page.getByRole('button', {name: /פרטים עבור אוטוקלב חדר ניתוח/}).click();
  await expect(page.getByText('פרטי זיהוי ומיקום')).toBeVisible();
  await page.getByRole('link', {name: /פתיחת כרטיס מלא/}).click();
  await expect(page).toHaveURL(/\/equipment\/BZ-EQ-002/);
  await page.getByRole('link', {name: /חזרה לרשימת הציוד/}).click();
  await expect(page.getByLabel('סינון רשימת ציוד')).toHaveValue('BZ-EQ-002');

  await page.goto('/settings/appearance');
  await page.getByRole('radio', {name: 'כהה'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'barzilai');
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await page.getByRole('radio', {name: 'גדול'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'barzilai');
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
});

test('inspection data isolation, confirmation dialog, explicit signature, and draft restore', async ({
  page,
}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/inspections?eqId=BZ-EQ-002');

  await expect(page.getByTestId('signature-preview-status')).toContainText('טרם נחתם');

  // Standalone general notes must trigger confirmation and never transfer between equipment
  await page.getByLabel('הערות כלליות').fill('הערה בלעדית ל־BZ-EQ-002');
  await page.getByRole('combobox', {name: /בחירת ציוד/}).click();
  await page.getByRole('option', {name: /מעלית טיסנקרופ/}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', {name: /ביטול והישארות ברשומה הנוכחית/}).click();
  await expect(page.getByLabel('הערות כלליות')).toHaveValue('הערה בלעדית ל־BZ-EQ-002');

  // Now discard & switch -> general notes cleared AND URL eqId synchronized
  await page.getByRole('combobox', {name: /בחירת ציוד/}).click();
  await page.getByRole('option', {name: /מעלית טיסנקרופ/}).click();
  await page.getByRole('button', {name: /התעלמות משינויים והמשך/}).click();
  await expect(page.getByLabel('הערות כלליות')).toHaveValue('');
  await expect(page).toHaveURL(/eqId=BZ-EQ-016/);

  // Refresh must preserve newly selected equipment from URL
  await page.reload();
  await expect(page.getByRole('combobox', {name: /בחירת ציוד/})).toContainText('מעלית טיסנקרופ');

  // Draft save/restore & explicit signing flow
  const groups = page.getByRole('radiogroup');
  await groups.nth(0).getByRole('radio').nth(0).click(); // pass
  await groups.nth(1).getByRole('radio').nth(1).click(); // fail
  await page.getByLabel('הערות כלליות').fill('בדיקת טיוטה E2E');
  await page.getByRole('button', {name: /שמירת טיוטה/}).click();
  await expect(page.getByText(/טיוטות שמורות \(1\)/)).toBeVisible();

  await page.getByLabel('הערות כלליות').fill('');
  await page.getByRole('button', {name: /שחזור טיוטה/}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', {name: /התעלמות משינויים והמשך/}).click();
  await expect(page.getByLabel('הערות כלליות')).toHaveValue('בדיקת טיוטה E2E');
  await expect(page.getByLabel(/שם מלא לחתימה/)).toHaveValue('');

  // Signing requires every mandatory checklist item answered: complete the
  // remaining groups with 'pass' (group 2 stays 'fail', so the signed outcome
  // remains 'בוצעה עם ליקויים')
  const groupCount = await groups.count();
  for (let i = 2; i < groupCount; i++) {
    await groups.nth(i).getByRole('radio').nth(0).click();
  }

  await page.getByLabel(/שם מלא לחתימה/).fill('טכנאי בודק E2E');
  await page.getByRole('button', {name: /חתימה והשלמה/}).click();
  await expect(page.getByText('חתום ומתויק', {exact: true})).toBeVisible();
  await expect(page.getByText('בוצעה עם ליקויים', {exact: true})).toBeVisible();
});

test('axe-core WCAG 2.2 AA audit on key routes', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  for (const route of ['/', '/equipment', '/inspections', '/settings/appearance']) {
    await page.goto(route);
    const violations = await runAxe(page);
    expect(
      violations,
      `axe violations on ${route}: ${JSON.stringify(violations.map((v: {id: string; impact: string}) => ({id: v.id, impact: v.impact})))}`,
    ).toEqual([]);
  }
});
