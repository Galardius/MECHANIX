import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import axe from 'axe-core';
import {expect, test, type Page} from '@playwright/test';

const candidatesDir = path.resolve('visual-review/candidates');

async function stabilize(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-27T08:00:00Z'));
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

async function applyAppearance(page: Page, mode: 'light' | 'dark', textSize: 'default' | 'large' = 'default') {
  await page.evaluate(
    ({nextMode, nextTextSize}) => {
      const root = document.documentElement;
      root.classList.toggle('dark', nextMode === 'dark');
      root.setAttribute('data-theme', 'mechanix-blue');
      root.setAttribute('data-text-size', nextTextSize);
      root.setAttribute('data-reduced-motion', 'true');
    },
    {nextMode: mode, nextTextSize: textSize},
  );
  await page.waitForTimeout(50);
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `Horizontal overflow at ${label}`).toBeLessThanOrEqual(0);
}

async function assertNoAxeViolations(page: Page, label: string) {
  await page.addScriptTag({content: axe.source});
  const violations = await page.evaluate(async () => {
    // @ts-expect-error axe injected into page window by addScriptTag
    const results = await window.axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
      },
    });
    return results.violations;
  });
  expect(
    violations,
    `axe violations at ${label}: ${JSON.stringify(violations.map((v: {id: string; impact: string}) => ({id: v.id, impact: v.impact})))}`,
  ).toEqual([]);
}

test('login screen responsive layout, keyboard a11y, axe-core, and visual candidates', async ({page}) => {
  mkdirSync(candidatesDir, {recursive: true});

  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/login');
  await stabilize(page);

  // Confirm RTL root contract and required labels
  const rootAttrs = await page.evaluate(() => ({
    dir: document.documentElement.getAttribute('dir'),
    lang: document.documentElement.getAttribute('lang'),
  }));
  expect(rootAttrs).toEqual({dir: 'rtl', lang: 'he'});
  await expect(page.getByRole('heading', {name: 'כניסה למערכת'})).toBeVisible();
  await expect(page.getByLabel('כתובת דוא״ל', {exact: true})).toBeVisible();
  await expect(page.getByLabel('סיסמה', {exact: true})).toBeVisible();
  await expect(page.getByRole('button', {name: 'כניסה'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'שכחת סיסמה?'})).toBeVisible();

  // Desktop light candidate + axe
  await applyAppearance(page, 'light');
  await assertNoHorizontalOverflow(page, '1440x900 light');
  await assertNoAxeViolations(page, '1440x900 light');
  writeFileSync(
    path.join(candidatesDir, 'login-desktop-light.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // Keyboard navigation check
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('כתובת דוא״ל', {exact: true})).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('סיסמה', {exact: true})).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', {name: 'הצגת סיסמה'})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('סיסמה', {exact: true})).toHaveAttribute('type', 'text');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('סיסמה', {exact: true})).toHaveAttribute('type', 'password');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', {name: 'כניסה'})).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', {name: 'שכחת סיסמה?'})).toBeFocused();

  // Validation error candidate + axe
  await page.getByRole('button', {name: 'כניסה'}).click();
  await expect(page.getByText('יש להזין כתובת דוא״ל.')).toBeVisible();
  await expect(page.getByText('יש להזין סיסמה.')).toBeVisible();
  await assertNoAxeViolations(page, '1440x900 validation error');
  writeFileSync(
    path.join(candidatesDir, 'login-validation-error-desktop-light.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // Desktop dark candidate + axe
  await page.goto('/login');
  await stabilize(page);
  await applyAppearance(page, 'dark');
  await assertNoHorizontalOverflow(page, '1440x900 dark');
  await assertNoAxeViolations(page, '1440x900 dark');
  writeFileSync(
    path.join(candidatesDir, 'login-desktop-dark.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // Auth notice/error-banner state candidate (dark)
  await page.getByRole('button', {name: 'שכחת סיסמה?'}).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await assertNoAxeViolations(page, '1440x900 dark notice');
  writeFileSync(
    path.join(candidatesDir, 'login-auth-notice-desktop-dark.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // Large text size check (desktop)
  await page.goto('/login');
  await stabilize(page);
  await applyAppearance(page, 'light', 'large');
  await assertNoHorizontalOverflow(page, '1440x900 large-text');
  writeFileSync(
    path.join(candidatesDir, 'login-desktop-large-text.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // Responsive sweep across all approved breakpoints
  for (const width of [320, 390, 430, 768, 1024, 1920]) {
    await page.setViewportSize({width, height: width <= 430 ? 844 : 900});
    await applyAppearance(page, 'light');
    await assertNoHorizontalOverflow(page, `${width}px light`);
  }

  // Mobile 390 light + dark candidates + axe
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/login');
  await stabilize(page);
  await applyAppearance(page, 'light');
  await assertNoAxeViolations(page, '390x844 light');
  writeFileSync(
    path.join(candidatesDir, 'login-mobile-light.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  await applyAppearance(page, 'dark');
  await assertNoAxeViolations(page, '390x844 dark');
  writeFileSync(
    path.join(candidatesDir, 'login-mobile-dark.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // Mobile 320px candidate + axe
  await page.setViewportSize({width: 320, height: 568});
  await applyAppearance(page, 'light');
  await assertNoHorizontalOverflow(page, '320x568 light');
  await assertNoAxeViolations(page, '320x568 light');
  writeFileSync(
    path.join(candidatesDir, 'login-mobile-320-light.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );
});
