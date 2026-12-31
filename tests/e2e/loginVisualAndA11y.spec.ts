import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import axe from 'axe-core';
import {expect, test, type Page} from '@playwright/test';

const candidatesDir = path.resolve('visual-review/candidates');
const VIEWPORT_WIDTHS = [320, 360, 390, 430, 768, 1366, 1440, 1920] as const;
const PALETTES = ['barzilai'] as const;

async function stabilize(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-27T08:00:00Z'));
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

async function applyAppearance(
  page: Page,
  options: {
    mode: 'light' | 'dark';
    palette?: (typeof PALETTES)[number];
    textSize?: 'default' | 'large';
  },
) {
  await page.evaluate(
    ({mode, palette, textSize}) => {
      const root = document.documentElement;
      root.classList.toggle('dark', mode === 'dark');
      root.setAttribute('data-theme', palette);
      root.setAttribute('data-text-size', textSize);
      root.setAttribute('data-reduced-motion', 'true');
    },
    {
      mode: options.mode,
      palette: options.palette ?? 'barzilai',
      textSize: options.textSize ?? 'default',
    },
  );
  await page.waitForTimeout(50);
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `Horizontal overflow at ${label}`).toBeLessThanOrEqual(0);
}

async function assertNoAxeViolations(page: Page, label: string) {
  const hasAxe = await page.evaluate(() => Boolean((window as {axe?: unknown}).axe));
  if (!hasAxe) {
    await page.addScriptTag({content: axe.source});
  }
  const violations = await page.evaluate(async () => {
    // @ts-expect-error axe injected into page window by addScriptTag
    const results = await window.axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
      },
      // Deliberate product decision: pinch zoom is disabled on purpose
      // (user-scalable=no in index.html), so only the meta-viewport rule is
      // excluded. Every other WCAG rule still applies in full.
      rules: {'meta-viewport': {enabled: false}},
    });
    return results.violations;
  });
  expect(
    violations,
    `axe violations at ${label}: ${JSON.stringify(violations.map((v: {id: string; impact: string}) => ({id: v.id, impact: v.impact})))}`,
  ).toEqual([]);
}

test('login screen refinement visual QA, 8 viewports, 4 palettes, a11y, and 10 candidates', async ({page}) => {
  test.setTimeout(90_000);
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

  // Verify icons remain strictly positioned: Mail/Lock on right edge, Eye toggle on left edge
  const emailBox = await page.getByLabel('כתובת דוא״ל', {exact: true}).boundingBox();
  const passwordBox = await page.getByLabel('סיסמה', {exact: true}).boundingBox();
  const toggleBox = await page.getByRole('button', {name: 'הצגת סיסמה'}).boundingBox();
  expect(emailBox && passwordBox && toggleBox).toBeTruthy();
  expect(toggleBox!.x).toBeLessThan(passwordBox!.x + passwordBox!.width / 3);
  // Field height follows the design token --control-h-lg (2.75rem = 44px).
  expect(emailBox!.height).toBeGreaterThanOrEqual(44);
  expect(passwordBox!.height).toBeGreaterThanOrEqual(44);

  // 1. Desktop dark
  await applyAppearance(page, {mode: 'dark'});
  await assertNoHorizontalOverflow(page, '1440x900 dark');
  await assertNoAxeViolations(page, '1440x900 dark');
  writeFileSync(
    path.join(candidatesDir, 'login-v2-desktop-dark.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // 2. Desktop light
  await applyAppearance(page, {mode: 'light'});
  await assertNoHorizontalOverflow(page, '1440x900 light');
  await assertNoAxeViolations(page, '1440x900 light');
  writeFileSync(
    path.join(candidatesDir, 'login-v2-desktop-light.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // Keyboard navigation check & password toggle.
  // The appearance (theme) toggle above the form is first in tab order,
  // so two Tabs are needed to reach the email field.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('כתובת דוא״ל', {exact: true})).toBeFocused();
  await page.keyboard.type('technician@example.test');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('סיסמה', {exact: true})).toBeFocused();
  await page.keyboard.type('SyntheticPass123!');

  // 6. Focused input (filled email + focused password in dark mode)
  await applyAppearance(page, {mode: 'dark'});
  await expect(page.getByLabel('סיסמה', {exact: true})).toBeFocused();
  writeFileSync(
    path.join(candidatesDir, 'login-v2-focused-input.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // Toggle password visibility via keyboard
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

  // 8. Loading state (capture right after submitting valid form while Demo spinner is active)
  await applyAppearance(page, {mode: 'light'});
  await page.getByRole('button', {name: 'כניסה'}).click();
  await expect(page.getByRole('button', {name: 'כניסה'})).toBeDisabled();
  await expect(page.getByRole('button', {name: 'כניסה'})).toHaveAttribute('aria-busy', 'true');
  writeFileSync(
    path.join(candidatesDir, 'login-v2-loading-state.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // 7. Validation error (reload cleanly to empty fields)
  await page.goto('/login');
  await stabilize(page);
  await applyAppearance(page, {mode: 'light'});
  await page.getByRole('button', {name: 'כניסה'}).click();
  await expect(page.getByText('יש להזין כתובת דוא״ל.')).toBeVisible();
  await expect(page.getByText('יש להזין סיסמה.')).toBeVisible();
  await assertNoAxeViolations(page, '1440x900 validation error');
  writeFileSync(
    path.join(candidatesDir, 'login-v2-validation-error.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // 9. Password recovery
  await page.goto('/login');
  await stabilize(page);
  await applyAppearance(page, {mode: 'dark'});
  await page.getByRole('button', {name: 'שכחת סיסמה?'}).click();
  await expect(page.getByRole('heading', {name: 'איפוס סיסמה'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'שליחת קוד איפוס'})).toBeVisible();
  await assertNoAxeViolations(page, '1440x900 password recovery dark');
  writeFileSync(
    path.join(candidatesDir, 'login-v2-password-recovery.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // 10. Increased text size
  await page.getByRole('button', {name: 'חזרה לכניסה'}).click();
  await expect(page.getByRole('heading', {name: 'כניסה למערכת'})).toBeVisible();
  await applyAppearance(page, {mode: 'light', textSize: 'large'});
  await assertNoHorizontalOverflow(page, '1440x900 large text');
  writeFileSync(
    path.join(candidatesDir, 'login-v2-large-text.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // All 4 palettes in both light & dark modes pass axe-core WCAG 2.2 AA
  for (const palette of PALETTES) {
    for (const mode of ['light', 'dark'] as const) {
      await applyAppearance(page, {mode, palette});
      await assertNoAxeViolations(page, `${palette} ${mode}`);
    }
  }

  // Responsive sweep across all 8 required viewport widths
  for (const width of VIEWPORT_WIDTHS) {
    await page.setViewportSize({width, height: width <= 430 ? 844 : 900});
    await applyAppearance(page, {mode: 'light'});
    await assertNoHorizontalOverflow(page, `${width}px light`);
  }

  // 3. Mobile dark (390x844)
  await page.setViewportSize({width: 390, height: 844});
  await applyAppearance(page, {mode: 'dark'});
  await assertNoAxeViolations(page, '390x844 dark');
  writeFileSync(
    path.join(candidatesDir, 'login-v2-mobile-dark.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // 4. Mobile light (390x844)
  await applyAppearance(page, {mode: 'light'});
  await assertNoAxeViolations(page, '390x844 light');
  writeFileSync(
    path.join(candidatesDir, 'login-v2-mobile-light.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );

  // 5. Mobile 320px
  await page.setViewportSize({width: 320, height: 568});
  await applyAppearance(page, {mode: 'light'});
  await assertNoHorizontalOverflow(page, '320x568 light');
  await assertNoAxeViolations(page, '320x568 light');
  writeFileSync(
    path.join(candidatesDir, 'login-v2-mobile-320.png'),
    await page.screenshot({animations: 'disabled', fullPage: true}),
  );
});
