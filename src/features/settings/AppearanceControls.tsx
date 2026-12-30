import * as React from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import {Check, Monitor, Moon, RotateCcw, Sun} from 'lucide-react';
import {
  useTheme,
  type InterfaceDensity,
  type TextSizeScale,
  type ThemeMode,
} from '@/app/providers/ThemeProvider';
import {cn} from '@/lib/utils';
import {Button} from '@/components/ui/button';
import {Switch} from '@/components/ui/switch';
import {Label} from '@/components/ui/label';
import {Separator} from '@/components/ui/separator';

const MODE_OPTIONS: readonly {
  readonly id: ThemeMode;
  readonly label: string;
  readonly subtitle: string;
  readonly previewMode: 'light' | 'dark' | 'system';
  readonly icon: React.ComponentType<{className?: string; strokeWidth?: number}>;
}[] = [
  {
    id: 'light',
    label: 'בהיר',
    subtitle: 'יום קליני חד',
    previewMode: 'light',
    icon: Sun,
  },
  {
    id: 'dark',
    label: 'כהה',
    subtitle: 'נייבי קטיפתי',
    previewMode: 'dark',
    icon: Moon,
  },
  {
    id: 'system',
    label: 'מערכת',
    subtitle: 'התאמה אוטומטית',
    previewMode: 'system',
    icon: Monitor,
  },
];

const DENSITY_OPTIONS: readonly {readonly id: InterfaceDensity; readonly label: string}[] = [
  {id: 'compact', label: 'צפוף'},
  {id: 'default', label: 'רגיל'},
  {id: 'comfortable', label: 'מרווח'},
];

const TEXT_SIZE_OPTIONS: readonly {readonly id: TextSizeScale; readonly label: string}[] = [
  {id: 'small', label: 'קטן'},
  {id: 'default', label: 'רגיל'},
  {id: 'large', label: 'גדול'},
];

function MiniShellPreview({mode}: {readonly mode: 'light' | 'dark'}) {
  return (
    <div
      data-preview-mode={mode}
      aria-hidden="true"
      dir="rtl"
      className="flex h-[74px] w-full overflow-hidden rounded-[var(--radius-nav)] border border-border bg-background"
    >
      {/* Mini RTL Sidebar */}
      <div className="flex w-[32%] shrink-0 flex-col gap-1 border-e border-sidebar-border bg-sidebar p-1.5">
        <span className="mb-0.5 h-1.5 w-9 rounded-full bg-foreground/80" />
        <div className="relative flex items-center gap-1 rounded-[4px] bg-[var(--sidebar-active-bg)] px-1.5 py-1">
          <span className="absolute inset-y-0.5 start-0 w-[2px] rounded-full bg-[var(--sidebar-active-indicator)]" />
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sidebar-active-fg)]" />
          <span className="h-1 flex-1 rounded-full bg-[var(--sidebar-active-fg)]/85" />
        </div>
        <div className="flex items-center gap-1 px-1.5 py-0.5">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/55" />
          <span className="h-1 w-7 rounded-full bg-sidebar-foreground/35" />
        </div>
        <div className="flex items-center gap-1 px-1.5 py-0.5">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/45" />
          <span className="h-1 w-5 rounded-full bg-sidebar-foreground/30" />
        </div>
      </div>

      {/* Mini Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col bg-background p-1.5">
        <div className="mb-1.5 flex items-center justify-between gap-1.5">
          <span className="h-2.5 flex-1 rounded-full border border-input/80 bg-[var(--input-bg)]" />
          <span className="h-2.5 w-5 shrink-0 rounded-full bg-[var(--accent-secondary)]" />
        </div>
        <div className="flex flex-1 flex-col justify-between rounded-[6px] border border-border bg-card p-1.5">
          <div className="space-y-1">
            <span className="block h-1.5 w-12 rounded-full bg-foreground/75" />
            <span className="block h-1 w-16 rounded-full bg-muted-foreground/45" />
          </div>
          <div className="flex items-center justify-between gap-1.5">
            <span className="mech-progress-fill h-1 flex-1 rounded-full" />
            <span className="inline-flex h-2.5 w-8 shrink-0 items-center justify-center rounded-[4px] bg-primary">
              <span className="h-0.5 w-4 rounded-full bg-primary-foreground/90" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface AppearanceControlsProps {
  readonly compact?: boolean;
}

export function AppearanceControls({compact = false}: AppearanceControlsProps) {
  const {preferences, resolvedDark, updatePreferences, resetPreferences} = useTheme();

  return (
    <div className="space-y-5">
      {/* Display Mode with Live Barzilai Light / Velvet Navy Previews */}
      <div className="space-y-2">
        <Label className="block font-semibold text-foreground">מצב תצוגה</Label>
        <RadioGroupPrimitive.Root
          value={preferences.mode}
          onValueChange={(value) => updatePreferences({mode: value as ThemeMode})}
          aria-label="מצב תצוגה"
          className={cn(
            'grid gap-2.5',
            compact ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-3',
          )}
        >
          {MODE_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = preferences.mode === option.id;
            const previewTarget: 'light' | 'dark' =
              option.previewMode === 'system'
                ? resolvedDark
                  ? 'dark'
                  : 'light'
                : option.previewMode;
            return (
              <RadioGroupPrimitive.Item
                key={option.id}
                value={option.id}
                aria-label={option.label}
                className={cn(
                  'group relative flex flex-col gap-2.5 rounded-[var(--radius-card)] border p-2.5 text-start transition-all duration-[var(--duration-fast)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  selected
                    ? 'border-[var(--interactive-fg)] bg-accent/40 ring-1 ring-[var(--interactive-fg)]/30 shadow-[var(--shadow-xs)]'
                    : 'border-border bg-card hover:border-input hover:bg-secondary/45',
                )}
              >
                <MiniShellPreview mode={previewTarget} />

                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        selected ? 'text-[var(--interactive-fg)]' : 'text-muted-foreground',
                      )}
                      strokeWidth={1.75}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[length:var(--fs-table)] font-semibold text-foreground">
                        {option.label}
                      </div>
                      <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
                        {option.subtitle}
                      </div>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                      selected
                        ? 'border-[var(--interactive-fg)] bg-primary text-primary-foreground'
                        : 'border-border bg-background text-transparent',
                    )}
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </span>
                </div>
              </RadioGroupPrimitive.Item>
            );
          })}
        </RadioGroupPrimitive.Root>
      </div>

      <Separator />

      {/* Interface Density */}
      <div className="space-y-2">
        <Label className="block font-semibold text-foreground">צפיפות ממשק</Label>
        <RadioGroupPrimitive.Root
          value={preferences.density}
          onValueChange={(value) => updatePreferences({density: value as InterfaceDensity})}
          aria-label="צפיפות ממשק"
          className="grid grid-cols-3 gap-2"
        >
          {DENSITY_OPTIONS.map((option) => {
            const selected = preferences.density === option.id;
            return (
              <RadioGroupPrimitive.Item
                key={option.id}
                value={option.id}
                className={cn(
                  'min-h-[var(--control-h-sm)] rounded-[var(--radius-btn-sm)] border px-3 text-[length:var(--fs-button)] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-ring',
                  selected
                    ? 'border-[var(--interactive-fg)] bg-accent text-accent-foreground'
                    : 'border-border bg-card text-foreground hover:bg-secondary/70',
                )}
              >
                {option.label}
              </RadioGroupPrimitive.Item>
            );
          })}
        </RadioGroupPrimitive.Root>
      </div>

      {/* Text Size */}
      <div className="space-y-2">
        <Label className="block font-semibold text-foreground">גודל טקסט</Label>
        <RadioGroupPrimitive.Root
          value={preferences.textSize}
          onValueChange={(value) => updatePreferences({textSize: value as TextSizeScale})}
          aria-label="גודל טקסט"
          className="grid grid-cols-3 gap-2"
        >
          {TEXT_SIZE_OPTIONS.map((option) => {
            const selected = preferences.textSize === option.id;
            return (
              <RadioGroupPrimitive.Item
                key={option.id}
                value={option.id}
                className={cn(
                  'min-h-[var(--control-h-sm)] rounded-[var(--radius-btn-sm)] border px-3 text-[length:var(--fs-button)] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-ring',
                  selected
                    ? 'border-[var(--interactive-fg)] bg-accent text-accent-foreground'
                    : 'border-border bg-card text-foreground hover:bg-secondary/70',
                )}
              >
                {option.label}
              </RadioGroupPrimitive.Item>
            );
          })}
        </RadioGroupPrimitive.Root>
      </div>

      <Separator />

      {/* Switches: Sidebar preference & Reduced motion */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="pref-sidebar-collapsed" className="cursor-pointer font-medium">
              סרגל צד מכווץ כברירת מחדל
            </Label>
            <p className="text-[length:var(--fs-badge)] text-muted-foreground">
              מציג אייקונים מרוכזים עם הסבר מרחף במסכי מחשב
            </p>
          </div>
          <Switch
            id="pref-sidebar-collapsed"
            checked={preferences.sidebarCollapsed}
            onCheckedChange={(checked) => updatePreferences({sidebarCollapsed: checked})}
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="pref-reduced-motion" className="cursor-pointer font-medium">
              הפחתת תנועה ואנימציות
            </Label>
            <p className="text-[length:var(--fs-badge)] text-muted-foreground">
              מבטל מעברים ואנימציות בממשק בנוסף להגדרת מערכת ההפעלה
            </p>
          </div>
          <Switch
            id="pref-reduced-motion"
            checked={preferences.reducedMotion}
            onCheckedChange={(checked) => updatePreferences({reducedMotion: checked})}
          />
        </div>
      </div>

      <Separator />

      <div className="flex justify-end">
        <Button type="button" variant="secondary" size="sm" onClick={resetPreferences}>
          <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
          <span>איפוס לברירת מחדל</span>
        </Button>
      </div>
    </div>
  );
}
