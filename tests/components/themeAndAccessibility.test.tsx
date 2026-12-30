import {describe, expect, it} from 'vitest';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import {
  ThemeProvider,
  UI_PREFS_STORAGE_KEY,
  useTheme,
} from '@/app/providers/ThemeProvider';
import {AppearanceControls} from '@/features/settings/AppearanceControls';

function ThemeProbe() {
  const {preferences, activeUserId, setActiveUserId} = useTheme();
  return (
    <div>
      <span data-testid="active-palette">{preferences.palette}</span>
      <span data-testid="active-mode">{preferences.mode}</span>
      <span data-testid="active-density">{preferences.density}</span>
      <span data-testid="active-text-size">{preferences.textSize}</span>
      <span data-testid="active-user">{activeUserId}</span>
      <button type="button" onClick={() => setActiveUserId('demo-manager-1')}>
        החלף משתמש
      </button>
    </div>
  );
}

describe('ThemeProvider & AppearanceControls', () => {
  it('switches modes, density, text size and persists under mechanix_2_ui_prefs_v1 without touching business storage', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem('mechanix_2_ssot_v1', '{"sentinel":true}');

    render(
      <ThemeProvider>
        <ThemeProbe />
        <AppearanceControls />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('active-palette')).toHaveTextContent('barzilai');
    expect(screen.getByTestId('active-mode')).toHaveTextContent('system');

    await user.click(screen.getByRole('radio', {name: 'כהה'}));
    await user.click(screen.getByRole('radio', {name: 'צפוף'}));
    await user.click(screen.getByRole('radio', {name: 'גדול'}));

    expect(document.documentElement.getAttribute('data-theme')).toBe('barzilai');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-density')).toBe('compact');
    expect(document.documentElement.getAttribute('data-text-size')).toBe('large');

    // Verify dedicated preference storage key
    const stored = JSON.parse(window.localStorage.getItem(UI_PREFS_STORAGE_KEY) ?? '{}');
    expect(stored.byUser['demo-tech-1'].palette).toBe('barzilai');
    expect(stored.byUser['demo-tech-1'].mode).toBe('dark');

    // Verify business storage was never overwritten
    expect(window.localStorage.getItem('mechanix_2_ssot_v1')).toBe('{"sentinel":true}');

    // Switching user scopes preferences independently
    await user.click(screen.getByRole('button', {name: 'החלף משתמש'}));
    expect(screen.getByTestId('active-palette')).toHaveTextContent('barzilai');
    expect(screen.getByTestId('active-density')).toHaveTextContent('default');
  });

  it('normalizes legacy stored palette ids transparently to barzilai and resets cleanly', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      UI_PREFS_STORAGE_KEY,
      JSON.stringify({
        currentUserId: 'demo-tech-1',
        byUser: {
          'demo-tech-1': {
            mode: 'dark',
            palette: 'graphite',
            density: 'comfortable',
          },
        },
      }),
    );

    render(
      <ThemeProvider>
        <ThemeProbe />
        <AppearanceControls />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('active-palette')).toHaveTextContent('barzilai');
    expect(screen.getByTestId('active-mode')).toHaveTextContent('dark');
    expect(screen.getByTestId('active-density')).toHaveTextContent('comfortable');

    await user.click(screen.getByRole('button', {name: 'איפוס לברירת מחדל'}));
    expect(screen.getByTestId('active-palette')).toHaveTextContent('barzilai');
    expect(screen.getByTestId('active-mode')).toHaveTextContent('system');
    expect(screen.getByTestId('active-density')).toHaveTextContent('default');
  });

  it('passes axe-core accessibility checks on AppearanceControls', async () => {
    const {container} = render(
      <ThemeProvider>
        <main>
          <AppearanceControls />
        </main>
      </ThemeProvider>,
    );

    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});
