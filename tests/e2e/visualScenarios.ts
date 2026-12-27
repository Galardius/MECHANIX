import type {Locator, Page} from '@playwright/test';

type Capture = (page: Page, name: string, options?: {
  fullPage?: boolean;
  target?: Locator;
}) => Promise<void>;

export async function renderReview(
  page: Page,
  device: 'desktop' | 'mobile',
  consume: (file: string, image: Buffer) => void,
  shellOnly = false,
) {
  await page.clock.setFixedTime(new Date('2026-12-27T08:00:00Z'));
  await page.emulateMedia({colorScheme: 'light', reducedMotion: 'reduce'});
  const run = device === 'desktop' ? desktop : mobile;
  await run(page, async (current, name, options) => {
    await current.waitForLoadState('networkidle');
    await current.evaluate(() => document.fonts.ready.then(() => true));
    const image = options?.target
      ? await options.target.screenshot({animations: 'disabled'})
      : await current.screenshot({animations: 'disabled', fullPage: options?.fullPage ?? true});
    consume(name + '.png', image);
  }, shellOnly);
}

const palettes = [
  {id: 'mechanix-blue', label: /Mechanix Blue/},
  {id: 'ice-blue', label: /Ice Blue/},
  {id: 'graphite', label: /Graphite/},
  {id: 'neutral', label: /Neutral/},
] as const;

async function desktop(page: Page, capture: Capture, shellOnly: boolean) {
  await page.setViewportSize({width: 1440, height: 900});

  await page.goto('/');
  await capture(page, 'dashboard-desktop-light');
  await capture(page, 'shell-header-desktop', {target: page.locator('header:visible').first()});
  await capture(page, 'shell-sidebar', {target: page.locator('aside:visible').first()});

  if (shellOnly) return;

  // Global search results candidate
  const search = page.getByLabel('חיפוש גלובלי');
  await search.fill('AC-OR-01');
  await page.getByRole('listbox', {name: 'תוצאות חיפוש'}).waitFor();
  await capture(page, 'global-search-results-desktop-light', {fullPage: false});
  await page.getByRole('button', {name: 'ניקוי חיפוש'}).click();

  await page.goto('/equipment');
  await capture(page, 'equipment-desktop-light');

  await page.getByRole('button', {name: /פרטים עבור אוטוקלב גיבוי חדר ניתוח/}).click();
  await page.getByText('פרטי זיהוי ומיקום').waitFor();
  await capture(page, 'equipment-drawer-desktop-light', {fullPage: false});

  await page.goto('/equipment/AC-OR-01');
  await capture(page, 'equipment-detail-desktop-light');

  await page.goto('/inspections?eqId=AC-OR-01');
  await capture(page, 'inspection-preview-desktop-light');

  await page.goto('/settings/appearance');
  await capture(page, 'appearance-desktop-light');

  await page.goto('/dev/design-system');
  await capture(page, 'design-system-desktop-light');

  // Collapsed sidebar candidate
  await page.goto('/');
  await page.getByRole('button', {name: 'כיווץ תפריט צד'}).click();
  await capture(page, 'dashboard-desktop-collapsed-sidebar');
  await page.getByRole('button', {name: 'הרחבת תפריט צד'}).click();

  // Notifications popover candidate
  await page.getByRole('button', {name: /התראות/}).first().click();
  await page.getByText('התראות פעילות').waitFor();
  await capture(page, 'notifications-popover-desktop-light', {fullPage: false});
  await page.keyboard.press('Escape');

  // User profile menu candidate
  await page.getByRole('button', {name: /פרופיל משתמש/}).first().click();
  await page.getByText('פרופיל אישי').waitFor();
  await capture(page, 'user-menu-desktop-light', {fullPage: false});
  await page.keyboard.press('Escape');

  // Dark mode
  await page.goto('/settings/appearance');
  await page.getByRole('button', {name: /מעבר למצב כהה/}).click();
  await page.goto('/');
  await capture(page, 'dashboard-desktop-dark');

  await page.goto('/inspections?eqId=AC-OR-01');
  await capture(page, 'inspection-preview-desktop-dark');

  for (const palette of palettes) {
    await page.goto('/settings/appearance');
    await page.getByRole('radio', {name: palette.label}).click();
    await page.getByRole('radio', {name: 'בהיר'}).click();
    await page.goto('/');
    await capture(page, `palette-${palette.id}-desktop-light`);

    await page.goto('/settings/appearance');
    await page.getByRole('radio', {name: 'כהה'}).click();
    await page.goto('/');
    await capture(page, `palette-${palette.id}-desktop-dark`);
  }
}

export async function mobile(page: Page, capture: Capture, shellOnly: boolean) {
  await page.setViewportSize({width: 390, height: 844});

  await page.goto('/');
  await capture(page, 'dashboard-mobile-light');
  await capture(page, 'shell-header-mobile', {target: page.locator('header:visible').first()});
  await capture(page, 'shell-mobile-nav', {target: page.getByRole('navigation', {name: 'ניווט תחתון'})});

  if (shellOnly) return;

  // Mobile global search candidate
  await page.getByLabel('חיפוש גלובלי').fill('AC-OR-01');
  await page.getByRole('listbox', {name: 'תוצאות חיפוש'}).waitFor();
  await capture(page, 'global-search-mobile-light', {fullPage: false});
  await page.getByRole('button', {name: 'ניקוי חיפוש'}).click();

  // Mobile navigation drawer candidate
  const moreBtn = page.getByRole('button', {name: /פתיחת תפריט ניווט מלא/});
  await moreBtn.click();
  await page.getByRole('dialog').waitFor();
  await capture(page, 'mobile-nav-drawer-light', {fullPage: false});
  await page.keyboard.press('Escape');

  // Mobile equipment drawer candidate
  await page.goto('/equipment');
  await capture(page, 'equipment-mobile-light');
  await page.getByRole('button', {name: /אוטוקלב גיבוי חדר ניתוח/}).first().click();
  await page.getByText('פרטי זיהוי ומיקום').waitFor();
  await capture(page, 'equipment-drawer-mobile-light', {fullPage: false});

  await page.goto('/inspections?eqId=AC-OR-01');
  await capture(page, 'inspection-preview-mobile-light');

  // Mobile dark dashboard candidate
  await page.goto('/settings/appearance');
  await page.getByRole('button', {name: /מעבר למצב כהה/}).click();
  await page.goto('/');
  await capture(page, 'dashboard-mobile-dark');

  for (const palette of palettes.slice(1)) {
    await page.goto('/settings/appearance');
    await page.getByRole('radio', {name: palette.label}).click();
    for (const mode of ['light', 'dark'] as const) {
      await page.goto('/settings/appearance');
      await page.getByRole('radio', {name: mode === 'light' ? 'בהיר' : 'כהה'}).click();
      await page.goto('/');
      await capture(page, `palette-${palette.id}-mobile-${mode}`);
    }
  }
}
