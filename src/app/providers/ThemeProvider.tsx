import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {useMediaQuery} from '@/hooks/useMediaQuery';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ThemePalette = 'barzilai';
export type InterfaceDensity = 'compact' | 'default' | 'comfortable';
export type TextSizeScale = 'small' | 'default' | 'large';

export interface UserAppearancePreferences {
  readonly mode: ThemeMode;
  readonly palette: ThemePalette;
  readonly density: InterfaceDensity;
  readonly textSize: TextSizeScale;
  readonly sidebarCollapsed: boolean;
  readonly reducedMotion: boolean;
  readonly favoriteContactIds: readonly string[];
  readonly recentEquipmentIds: readonly string[];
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
    id: 'barzilai',
    name: 'Barzilai Navy',
    subtitle: 'תכלת חשמלי ומג׳נטה על נייבי עמוק',
    primarySeed: '#0284C7',
    secondarySeed: '#EC4899',
    lightSurface: '#F5F8FC',
    darkSurface: '#0B1120',
  },
];

export const DEFAULT_APPEARANCE_PREFS: UserAppearancePreferences = {
  mode: 'system',
  palette: 'barzilai',
  density: 'default',
  textSize: 'default',
  sidebarCollapsed: false,
  reducedMotion: false,
  favoriteContactIds: [],
  recentEquipmentIds: [],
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
  return val === 'barzilai';
}

function isValidDensity(val: unknown): val is InterfaceDensity {
  return val === 'compact' || val === 'default' || val === 'comfortable';
}

function isValidTextSize(val: unknown): val is TextSizeScale {
  return val === 'small' || val === 'default' || val === 'large';
}

function normalizeStringList(val: unknown, maxLen: number): readonly string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === 'string' && item.trim().length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
      if (out.length >= maxLen) break;
    }
  }
  return out;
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
    favoriteContactIds: normalizeStringList(partial?.favoriteContactIds, 200),
    recentEquipmentIds: normalizeStringList(partial?.recentEquipmentIds, 8),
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
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');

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
        const updated: UserAppearancePreferences = {
          ...current,
          ...patch,
          palette: 'barzilai',
        };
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
