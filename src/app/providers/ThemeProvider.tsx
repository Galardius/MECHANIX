import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ThemePalette = 'mechanix-blue' | 'ice-blue' | 'graphite' | 'neutral';
export type InterfaceDensity = 'compact' | 'default' | 'comfortable';
export type TextSizeScale = 'small' | 'default' | 'large';

export interface UserAppearancePreferences {
  readonly mode: ThemeMode;
  readonly palette: ThemePalette;
  readonly density: InterfaceDensity;
  readonly textSize: TextSizeScale;
  readonly sidebarCollapsed: boolean;
  readonly reducedMotion: boolean;
}

export interface PaletteMeta {
  readonly id: ThemePalette;
  readonly name: string;
  readonly subtitle: string;
  readonly primarySeed: string;
  readonly secondarySeed: string;
  readonly lightSurface: string;
  readonly darkSurface: string;
}

export const THEME_PALETTES: readonly PaletteMeta[] = [
  {
    id: 'mechanix-blue',
    name: 'Mechanix Blue',
    subtitle: 'ברירת מחדל',
    primarySeed: '#0066FF',
    secondarySeed: '#00B8D9',
    lightSurface: '#F5F7FB',
    darkSurface: '#0B1120',
  },
  {
    id: 'ice-blue',
    name: 'Ice Blue',
    subtitle: 'תכלת קליני',
    primarySeed: '#0284C7',
    secondarySeed: '#22D3EE',
    lightSurface: '#F4F8FB',
    darkSurface: '#09131D',
  },
  {
    id: 'graphite',
    name: 'Graphite',
    subtitle: 'גרפיט טכני',
    primarySeed: '#475569',
    secondarySeed: '#94A3B8',
    lightSurface: '#F4F6F8',
    darkSurface: '#0F131A',
  },
  {
    id: 'neutral',
    name: 'Neutral',
    subtitle: 'ניטרלי מאוזן',
    primarySeed: '#27272A',
    secondarySeed: '#A1A1AA',
    lightSurface: '#F6F6F7',
    darkSurface: '#101012',
  },
];

export const DEFAULT_APPEARANCE_PREFS: UserAppearancePreferences = {
  mode: 'system',
  palette: 'mechanix-blue',
  density: 'default',
  textSize: 'default',
  sidebarCollapsed: false,
  reducedMotion: false,
};

export const UI_PREFS_STORAGE_KEY = 'mechanix_2_ui_prefs_v1';

interface StoredUiPrefsPayload {
  currentUserId: string;
  theme?: 'light' | 'dark' | 'system';
  byUser: Record<string, Partial<UserAppearancePreferences>>;
}

/**
 * Future synchronization contract for authenticated backend profiles.
 */
export interface PreferencesSyncAdapter {
  syncPreferences(userId: string, prefs: UserAppearancePreferences): Promise<void>;
}

const noopSyncAdapter: PreferencesSyncAdapter = {
  async syncPreferences() {
    // Future integration point for Cloudflare Workers / D1 user profile sync
  },
};

function isValidMode(val: unknown): val is ThemeMode {
  return val === 'light' || val === 'dark' || val === 'system';
}

function isValidPalette(val: unknown): val is ThemePalette {
  return val === 'mechanix-blue' || val === 'ice-blue' || val === 'graphite' || val === 'neutral';
}

function isValidDensity(val: unknown): val is InterfaceDensity {
  return val === 'compact' || val === 'default' || val === 'comfortable';
}

function isValidTextSize(val: unknown): val is TextSizeScale {
  return val === 'small' || val === 'default' || val === 'large';
}

function normalizeUserPrefs(
  partial: Partial<UserAppearancePreferences> | undefined,
  legacyTheme?: string,
): UserAppearancePreferences {
  const fallbackMode: ThemeMode = isValidMode(legacyTheme) ? legacyTheme : DEFAULT_APPEARANCE_PREFS.mode;
  return {
    mode: isValidMode(partial?.mode) ? partial.mode : fallbackMode,
    palette: isValidPalette(partial?.palette) ? partial.palette : DEFAULT_APPEARANCE_PREFS.palette,
    density: isValidDensity(partial?.density) ? partial.density : DEFAULT_APPEARANCE_PREFS.density,
    textSize: isValidTextSize(partial?.textSize) ? partial.textSize : DEFAULT_APPEARANCE_PREFS.textSize,
    sidebarCollapsed:
      typeof partial?.sidebarCollapsed === 'boolean'
        ? partial.sidebarCollapsed
        : DEFAULT_APPEARANCE_PREFS.sidebarCollapsed,
    reducedMotion:
      typeof partial?.reducedMotion === 'boolean'
        ? partial.reducedMotion
        : DEFAULT_APPEARANCE_PREFS.reducedMotion,
  };
}

function readStoredPayload(defaultUserId: string): StoredUiPrefsPayload {
  try {
    const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (!raw) {
      return {currentUserId: defaultUserId, byUser: {}};
    }
    const parsed = JSON.parse(raw) as Partial<StoredUiPrefsPayload>;
    return {
      currentUserId:
        typeof parsed.currentUserId === 'string' && parsed.currentUserId.length > 0
          ? parsed.currentUserId
          : defaultUserId,
      theme: isValidMode(parsed.theme) ? parsed.theme : undefined,
      byUser: parsed.byUser && typeof parsed.byUser === 'object' ? parsed.byUser : {},
    };
  } catch {
    return {currentUserId: defaultUserId, byUser: {}};
  }
}

function writeStoredPayload(payload: StoredUiPrefsPayload): void {
  try {
    window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage quota or private browsing mode: keep runtime state intact
  }
}

function getSystemDarkPreference(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export interface ThemeContextValue {
  readonly activeUserId: string;
  readonly preferences: UserAppearancePreferences;
  readonly resolvedDark: boolean;
  readonly setActiveUserId: (userId: string) => void;
  readonly updatePreferences: (patch: Partial<UserAppearancePreferences>) => void;
  readonly toggleLightDark: () => void;
  readonly toggleSidebarCollapsed: () => void;
  readonly resetPreferences: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  readonly children: React.ReactNode;
  readonly defaultUserId?: string;
  readonly syncAdapter?: PreferencesSyncAdapter;
}

export function ThemeProvider({
  children,
  defaultUserId = 'demo-tech-1',
  syncAdapter = noopSyncAdapter,
}: ThemeProviderProps) {
  const [payload, setPayload] = useState<StoredUiPrefsPayload>(() =>
    readStoredPayload(defaultUserId),
  );
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemDarkPreference());

  const activeUserId = payload.currentUserId;
  const preferences = useMemo(
    () => normalizeUserPrefs(payload.byUser[activeUserId], payload.theme),
    [payload, activeUserId],
  );

  const resolvedDark =
    preferences.mode === 'dark' || (preferences.mode === 'system' && systemDark);

  // Apply attributes cleanly to documentElement
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedDark);
    root.setAttribute('data-theme', preferences.palette);
    root.setAttribute('data-density', preferences.density);
    root.setAttribute('data-text-size', preferences.textSize);
    root.setAttribute('data-reduced-motion', preferences.reducedMotion ? 'true' : 'false');
  }, [resolvedDark, preferences]);

  // Listen to OS dark mode changes when mode === 'system'
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Cross-tab synchronization on mechanix_2_ui_prefs_v1 only
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === UI_PREFS_STORAGE_KEY) {
        setPayload(readStoredPayload(defaultUserId));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [defaultUserId]);

  const setActiveUserId = useCallback((userId: string) => {
    setPayload((prev) => {
      const next: StoredUiPrefsPayload = {...prev, currentUserId: userId};
      writeStoredPayload(next);
      return next;
    });
  }, []);

  const updatePreferences = useCallback(
    (patch: Partial<UserAppearancePreferences>) => {
      setPayload((prev) => {
        const current = normalizeUserPrefs(prev.byUser[prev.currentUserId], prev.theme);
        const updated: UserAppearancePreferences = {...current, ...patch};
        const next: StoredUiPrefsPayload = {
          currentUserId: prev.currentUserId,
          theme: updated.mode,
          byUser: {
            ...prev.byUser,
            [prev.currentUserId]: updated,
          },
        };
        writeStoredPayload(next);
        void syncAdapter.syncPreferences(prev.currentUserId, updated);
        return next;
      });
    },
    [syncAdapter],
  );

  const toggleLightDark = useCallback(() => {
    updatePreferences({mode: resolvedDark ? 'light' : 'dark'});
  }, [resolvedDark, updatePreferences]);

  const toggleSidebarCollapsed = useCallback(() => {
    updatePreferences({sidebarCollapsed: !preferences.sidebarCollapsed});
  }, [preferences.sidebarCollapsed, updatePreferences]);

  const resetPreferences = useCallback(() => {
    updatePreferences({...DEFAULT_APPEARANCE_PREFS});
  }, [updatePreferences]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      activeUserId,
      preferences,
      resolvedDark,
      setActiveUserId,
      updatePreferences,
      toggleLightDark,
      toggleSidebarCollapsed,
      resetPreferences,
    }),
    [
      activeUserId,
      preferences,
      resolvedDark,
      setActiveUserId,
      updatePreferences,
      toggleLightDark,
      toggleSidebarCollapsed,
      resetPreferences,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
