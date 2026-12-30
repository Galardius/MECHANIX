import {expect, test} from '@playwright/test';
import axe from 'axe-core';

/**
 * Comprehensive responsive matrix, mobile DOM ordering, RTL, functional,
 * and WCAG 2.2 AA (axe-core) E2E suite.
 * Covers all 8 required viewport widths across all 9 required routes.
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
  {path: '/equipment/AC-OR-01', heading: /אוטוקלב גיבוי חדר ניתוח|AC-OR-01/},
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
        const searchBox = await page.getByLabel('חיפוש גלובלי').boundingBox();
        expect(searchBox).not.toBeNull();
        expect(searchBox!.width).toBeGreaterThanOrEqual(vp.width - 48);
      }
    }
  });
}

for (const width of [320, 390, 430, 768] as const) {
  test(`mobile/tablet dashboard order quickActions < tasks < alerts < upcoming at ${width}px`, async ({
    page,
  }) => {
    const height = width === 768 ? 1024 : 844;
    await page.setViewportSize({width, height});
    await page.goto('/');

    await expect(page.getByRole('tab', {name: 'היום'})).toHaveAttribute('aria-selected', 'true');

    const quickActionsBox = await page.locator('section[aria-label="פעולות מהירות"]').boundingBox();
    const tasksBox = await page.getByTestId('dashboard-tasks-card').boundingBox();
    const alertsBox = await page.getByTestId('dashboard-alerts-section').boundingBox();
    const upcomingBox = await page.getByTestId('dashboard-upcoming-card').boundingBox();

    expect(quickActionsBox).not.toBeNull();
    expect(tasksBox).not.toBeNull();
    expect(alertsBox).not.toBeNull();
    expect(upcomingBox).not.toBeNull();

    expect(quickActionsBox!.y, `quickActions < tasks at ${width}px`).toBeLessThan(tasksBox!.y);
    expect(tasksBox!.y, `tasks < alerts at ${width}px`).toBeLessThan(alertsBox!.y);
    expect(alertsBox!.y, `alerts < upcoming at ${width}px`).toBeLessThan(upcomingBox!.y);

    if (width === 390) {
      // Ensure open tasks heading & range tablist are visible within initial 390x844 viewport
      const tasksHeadingBox = await page.getByRole('heading', {name: 'משימות פתוחות'}).boundingBox();
      const rangeTablistBox = await page
        .getByRole('tablist', {name: 'טווח זמן למשימות'})
        .boundingBox();
      expect(tasksHeadingBox).not.toBeNull();
      expect(rangeTablistBox).not.toBeNull();
      expect(tasksHeadingBox!.y + tasksHeadingBox!.height).toBeLessThanOrEqual(844);
      expect(rangeTablistBox!.y + rangeTablistBox!.height).toBeLessThanOrEqual(844);
    }
  });
}

test('equipment primary action is reachable at 1024px without horizontal scroll', async ({page}) => {
  await page.setViewportSize({width: 1024, height: 768});
  await page.goto('/equipment');

  const firstAction = page.getByRole('button', {name: /פרטים עבור /}).first();
  await expect(firstAction).toBeVisible();
  const box = await firstAction.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(1024);
});

test('desktop sidebar collapse, equipment drawer, global search, and theme switching', async ({
  page,
}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/');

  const sidebar = page.getByRole('complementary', {name: 'ניווט ראשי'});
  await expect(sidebar).toHaveAttribute('data-collapsed', 'false');
  await page.getByRole('button', {name: 'כיווץ תפריט צד'}).click();
  await expect(sidebar).toHaveAttribute('data-collapsed', 'true');

  const search = page.getByLabel('חיפוש גלובלי');
  await search.fill('AC-OR-01');
  await expect(page.getByRole('listbox', {name: 'תוצאות חיפוש'})).toBeVisible();
  await page.getByRole('button', {name: 'ניקוי חיפוש'}).click();
  await expect(page.getByRole('listbox', {name: 'תוצאות חיפוש'})).toBeHidden();

  await page.goto('/equipment');
  await page.getByLabel('סינון רשימת ציוד').fill('AC-OR-01');
  await page.getByRole('button', {name: /פרטים עבור אוטוקלב גיבוי חדר ניתוח/}).click();
  await expect(page.getByText('פרטי זיהוי ומיקום')).toBeVisible();
  await page.getByRole('link', {name: /פתיחת כרטיס מלא/}).click();
  await expect(page).toHaveURL(/\/equipment\/AC-OR-01/);
  await page.getByRole('link', {name: /חזרה לרשימת הציוד/}).click();
  await expect(page.getByLabel('סינון רשימת ציוד')).toHaveValue('AC-OR-01');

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
  await page.goto('/inspections?eqId=AC-OR-01');

  await expect(page.getByTestId('signature-preview-status')).toContainText('טרם נחתם');

  // Standalone general notes must trigger confirmation and never transfer between equipment
  await page.getByLabel('הערות כלליות').fill('הערה בלעדית ל־AC-OR-01');
  await page.getByRole('combobox', {name: /בחירת ציוד/}).click();
  await page.getByRole('option', {name: /מעלית ראשית/}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', {name: /ביטול והישארות ברשומה הנוכחית/}).click();
  await expect(page.getByLabel('הערות כלליות')).toHaveValue('הערה בלעדית ל־AC-OR-01');

  // Now discard & switch -> general notes cleared AND URL eqId synchronized
  await page.getByRole('combobox', {name: /בחירת ציוד/}).click();
  await page.getByRole('option', {name: /מעלית ראשית/}).click();
  await page.getByRole('button', {name: /התעלמות משינויים והמשך/}).click();
  await expect(page.getByLabel('הערות כלליות')).toHaveValue('');
  await expect(page).toHaveURL(/eqId=ELV-MAIN/);

  // Refresh must preserve newly selected equipment from URL
  await page.reload();
  await expect(page.getByRole('combobox', {name: /בחירת ציוד/})).toContainText('מעלית ראשית');

  // Draft save/restore & explicit signing flow
  const groups = page.getByRole('radiogroup');
  await groups.nth(0).getByRole('radio').nth(0).click(); // pass
  await groups.nth(1).getByRole('radio').nth(1).click(); // fail
  await page.getByLabel('הערות כלליות').fill('בדיקת טיוטה E2E');
  await page.getByRole('button', {name: /שמירת טיוטה/}).click();
  await expect(page.getByText(/טיוטות הדגמה שמורות \(1\)/)).toBeVisible();

  await page.getByLabel('הערות כלליות').fill('');
  await page.getByRole('button', {name: /שחזור טיוטה/}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', {name: /התעלמות משינויים והמשך/}).click();
  await expect(page.getByLabel('הערות כלליות')).toHaveValue('בדיקת טיוטה E2E');
  await expect(page.getByLabel(/שם מלא לחתימת הדגמה/)).toHaveValue('');

  await page.getByLabel(/שם מלא לחתימת הדגמה/).fill('טכנאי בודק E2E');
  await page.getByRole('button', {name: /חתימה והשלמת תצוגה/}).click();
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

for (const width of [390, 1366]) {
  test('catalog scopes, quantities and back navigation ' + width, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.goto('/equipment?q=123');
    await expect(page.getByLabel('סינון רשימת ציוד')).toHaveValue('123');
    await page.getByRole('tab', {name: 'מחלקות ומיקומים'}).click();
    await page.getByRole('button', {name: /הצגה של תשתיות טכניות · מבנה מרכזי/}).click();
    await expect(page.getByText('2 רשומות · 2 יחידות')).toBeVisible();
    await expect(page.getByText('DEMO-CMP-02')).not.toBeVisible();
    await page.reload();
    await expect(page.getByText('2 רשומות · 2 יחידות')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('tab', {name: 'מחלקות ומיקומים'})).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', {name: 'קטגוריות ומשפחות'}).click();
    await page.getByRole('button', {name: /סינון לפי משפחת שוטפי סירים/}).click();
    await expect(page.getByText('רשומה אחת · 6 יחידות')).toBeVisible();
    await page.getByText('DEMO-GRP-01', {exact: true}).filter({visible: true}).first().click();
    await page.getByRole('link', {name: /פתיחת כרטיס מלא/}).click();
    await page.getByRole('link', {name: /חזרה לרשימת הציוד/}).click();
    await expect(page.getByText('רשומה אחת · 6 יחידות')).toBeVisible();
    await page.getByRole('button', {name: 'ניקוי סינון'}).first().click();
    await expect(page.getByText('11 רשומות · 16 יחידות')).toBeVisible();
    await expect(page.evaluate(() => document.documentElement.scrollWidth)).resolves.toBe(width);
  });
}

test('mobile inspection sticky actions remain unobstructed by fixed bottom nav', async ({page}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/inspections?eqId=AC-OR-01');

  const bottomNav = page.getByRole('navigation', {name: 'ניווט תחתון'});
  const navBox = await bottomNav.boundingBox();
  expect(navBox).not.toBeNull();

  const signBtn = page.getByRole('button', {name: /חתימה והשלמת תצוגה/});
  await signBtn.scrollIntoViewIfNeeded();
  const signBox = await signBtn.boundingBox();
  expect(signBox).not.toBeNull();
  expect(signBox!.y + signBox!.height).toBeLessThanOrEqual(navBox!.y + 2);

  const saveDraftBtn = page.getByRole('button', {name: /שמירת טיוטה/});
  await saveDraftBtn.scrollIntoViewIfNeeded();
  const draftBox = await saveDraftBtn.boundingBox();
  expect(draftBox).not.toBeNull();
  expect(draftBox!.y + draftBox!.height).toBeLessThanOrEqual(navBox!.y + 2);

  expect(pageErrors, `Uncaught page errors: ${pageErrors.join('; ')}`).toEqual([]);
  expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
});

test('all 4 palettes in light and dark modes maintain no overflow and pass axe-core', async ({
  page,
}) => {
  const palettes = [/Mechanix Blue/, /Ice Blue/, /Graphite/, /Neutral/];
  await page.setViewportSize({width: 1440, height: 900});
  for (const label of palettes) {
    for (const mode of ['בהיר', 'כהה'] as const) {
      await page.goto('/settings/appearance');
      await page.getByRole('radio', {name: label}).click();
      await page.getByRole('radio', {name: mode}).click();
      await page.goto('/');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow, `Overflow on / with ${label} ${mode}`).toBe(false);
      const violations = await runAxe(page);
      expect(
        violations,
        `axe violations on / with ${label} ${mode}: ${JSON.stringify(violations.map((v: {id: string; impact: string}) => ({id: v.id, impact: v.impact})))}`,
      ).toEqual([]);
    }
  }
});

test('mobile full inspection completion across checklist, notes, draft save, keyboard, and signature', async ({
  page,
}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/inspections?eqId=AC-OR-01');

  const header = page.locator('header:visible').first();
  const groups = page.getByRole('radiogroup');
  await expect(groups.first()).toBeVisible();
  const groupCount = await groups.count();
  expect(groupCount).toBeGreaterThanOrEqual(4);

  // Fill every checklist item using normal pointer clicks (no force)
  await groups.nth(0).getByRole('radio').nth(0).click(); // pass
  await groups.nth(1).getByRole('radio').nth(1).click(); // fail
  await page.getByLabel('הערה לסעיף 2').fill('ליקוי שנמצא בבדיקת מובייל');

  // Scroll down past item 3 and then back up to explicitly guard sticky-header interception
  await page.getByLabel(/שם מלא לחתימת הדגמה/).scrollIntoViewIfNeeded();
  await groups.nth(2).getByRole('radio').nth(2).click(); // na
  const thirdBox = await groups.nth(2).getByRole('radio').nth(2).boundingBox();
  const hdrBox = await header.boundingBox();
  expect(thirdBox).not.toBeNull();
  expect(hdrBox).not.toBeNull();
  expect(thirdBox!.y).toBeGreaterThanOrEqual(hdrBox!.y + hdrBox!.height - 1);
  await page.getByLabel('הערה לסעיף 3').fill('לא רלוונטי במצב בדיקה');

  // Complete remaining items; verify keyboard arrow navigation works on the 4th group
  const fourthPass = groups.nth(3).getByRole('radio').nth(0);
  await fourthPass.click();
  await fourthPass.press('ArrowLeft');
  await expect(groups.nth(3).getByRole('radio').nth(1)).toBeChecked();
  await groups.nth(3).getByRole('radio').nth(1).press('ArrowRight');
  await expect(fourthPass).toBeChecked();
  for (let i = 4; i < groupCount; i++) {
    await groups.nth(i).getByRole('radio').nth(0).click();
  }

  await page.getByLabel('הערות כלליות').fill('בדיקת השלמה מלאה במובייל');
  await page.getByRole('button', {name: /שמירת טיוטה/}).click();
  await expect(page.getByText(/טיוטות הדגמה שמורות \(1\)/)).toBeVisible();

  await page.getByLabel(/שם מלא לחתימת הדגמה/).fill('טכנאי מובייל');
  await page.getByRole('button', {name: /חתימה והשלמת תצוגה/}).click();
  await expect(page.getByText('חתום ומתויק', {exact: true})).toBeVisible();
  await expect(page.getByText('בוצעה עם ליקויים', {exact: true})).toBeVisible();

  // Verify the 3rd checklist radio group remains unobstructed after reverse scrolling on 320, 430, 768px
  for (const vp of [
    {width: 320, height: 640},
    {width: 430, height: 932},
    {width: 768, height: 1024},
  ]) {
    await page.setViewportSize(vp);
    await page.getByLabel(/שם מלא לחתימת הדגמה/).scrollIntoViewIfNeeded();
    const target = groups.nth(2).getByRole('radio').nth(2);
    await target.click();
    const box = await target.boundingBox();
    const hdr = await header.boundingBox();
    expect(box).not.toBeNull();
    expect(hdr).not.toBeNull();
    expect(box!.y, `item 3 unobstructed at ${vp.width}px`).toBeGreaterThanOrEqual(
      hdr!.y + hdr!.height - 1,
    );
  }
});
