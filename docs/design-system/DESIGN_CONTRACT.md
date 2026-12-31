# MECHANIX — Design System Contract

Official application name: **MECHANIX**  
Hebrew description: **פורטל ניהול ותחזוקת מערכות אלקטרו־מכניות**

This contract captures the approved Milestone 1.2 implementation decisions for the application shell, design tokens, typography, icons, soft elevation, color palettes, responsive behavior, and governance rules.

> This contract is the authoritative design reference aligned with `src/styles/` and `scripts/design-governance-check.mjs`. The historical AI Studio documents formerly kept under `docs/archive/aistudio/` were removed on 31 December 2026.

---

## 1. Visual Direction
- Modern Minimal SaaS + technical enterprise software.
- Soft Elevation, restrained physical depth, neutral surfaces, precise geometry, subtle vertical gradients, minimal visual noise.
- Native Hebrew RTL (`dir="rtl"`, `lang="he"`) with CSS logical properties throughout.
- Never display application version numbers in the UI.
- Never mask layout overflow defects with global `overflow-x: clip` / `overflow-x: hidden` on `html` or `body`.

## 2. Three-Layer Token Architecture
1. **Primitive tokens** (`src/styles/tokens.css`): spacing (`4, 8, 12, 16, 20, 24, 32, 48px`), radii, icon sizes, shell dimensions, motion durations (`140ms / 220ms / 240ms`), z-index scale.
2. **Semantic tokens** (`src/styles/themes/barzilai.css`, `src/styles/status.css`): `--background`, `--foreground`, `--card`, `--primary`, `--secondary`, `--muted`, `--accent`, `--border`, `--input`, `--ring`, `--sidebar*`, operational status & frequency colors.
3. **Component tokens** (`src/styles/globals.css`, `src/styles/shadows.css`, `src/styles/typography.css`): `.mech-card`, `.mech-btn-primary`, `.mech-btn-secondary`, `.mech-field`, `.mech-wordmark`, `.mech-code`, elevation levels 0–4.

## 3. Approved Shell Dimensions
| Token | Desktop | Mobile (`< 1024px`) |
|---|---|---|
| Expanded sidebar | `248px` (`15.5rem`) | Right drawer, max `320px` |
| Collapsed sidebar | `64px` (`4rem`) | N/A |
| Header minimum height | `64px` (`4rem`) | `56px` single row + expandable search bar |
| Page horizontal padding | `24px` (`1.5rem`) | `16px` (`1rem`) |
| Standard card gap | `16px` (`1rem`) | `12px` (`0.75rem`) |
| Card padding | `20px` (`1.25rem`) | `16px` (`1rem`) |
| Dashboard max width | `1600px` (`100rem`) | Full width |
| Global search max width | `560px` (`35rem`) | Full width (`min-h: 44px`) |
| Bottom navigation | Hidden | `64px` + `env(safe-area-inset-bottom)` |
| Avatar diameter | `34px` | `32px` |

## 4. Typography (Locally Hosted, Zero Runtime CDN)
- **Primary**: `Heebo Variable`
- **Technical / IDs**: `JetBrains Mono Variable` (`direction: ltr; unicode-bidi: isolate;`)
- **Wordmark (`MECHANIX`)**: `Play` (weight `700`, closest genuine supported weight to `600`), `22px` desktop / `20px` mobile.
- User scaling preserved via `data-text-size` (`small`, `default`, `large`).

## 5. Icon System
- `lucide-react` exclusively, default `strokeWidth={1.75}` (`ICON_STROKE_WIDTH`).
- Centralized size tokens: inline `14px`, small `16px`, buttons `18px`, nav/header `20px`, mobile nav `22px`, quick actions `24px`, empty states `40px`.
- Navigation icons: `House`, `CalendarDays`, `ClipboardCheck`, `ListChecks`, `Cpu`, `BookOpen`, `FileText`, `Users`, `BarChart3`, `Settings`.

## 6. Approved Color Palette & Independence
- **Single approved palette**: `barzilai` (Barzilai Navy), **default mode**: `system`, persisted under `mechanix_2_ui_prefs_v1`.
- The palette defines Light + Dark token sets in the single theme file `src/styles/themes/barzilai.css`; `ThemeProvider` (`src/app/providers/ThemeProvider.tsx`) accepts `barzilai` only and normalizes any other stored value to it.
- The palette **never** changes geometry or operational status/frequency semantics (`success`, `warning`, `error`, `info`, `archived`; monthly/quarterly/annual/exceptional/vendor). Operational status & frequency tokens live exclusively in `src/styles/status.css`.

## 7. Change-Scope Protocol
Every visual modification must declare the smallest valid scope:
`LOCAL` → `COMPONENT` → `FEATURE` → `LAYOUT` → `GLOBAL`

Before changing UI:
1. Identify intended outcome.
2. Inspect existing shared components (`src/components/`).
3. Inspect existing tokens (`src/styles/`).
4. Identify affected routes and responsive consequences (`320–1920px`).
5. Preserve domain rules, accessibility (`WCAG 2.2 AA`), and tests.
6. Run only a focused local check on what changed (`bun run typecheck` or the single relevant test), per `AGENTS.md`. The full suite runs in CI on every push and PR to `main`. Do not run `test:e2e`, visual tests, `check:recovery`, or `build` automatically unless the user explicitly asks.

## 8. Automated Safeguards
Enforced by `scripts/design-governance-check.mjs` (`bun run check:design`):
- No global `overflow-x: clip` / `overflow-x: hidden` on `html` or `body`.
- The single theme file (`src/styles/themes/barzilai.css`) defines the required light & dark semantic tokens, with exact light/dark token symmetry, and never overrides operational tokens.
- No hardcoded hex colors in `src/features/`, `src/components/` and `src/layouts/` TSX files (including `AppearanceControls.tsx`, which renders miniature previews directly from semantic CSS tokens).
- No external Google Fonts CDN references in `index.html` or `src/styles/`.

## 9. Visual Approval Workflow
- Unapproved review candidates are generated under `visual-review/candidates/` via `bun run test:visual`.
- The active approved baselines are the four technical reference crops under `visual-review/shell/` (see §10).
- `visual-review/approved/` does not exist yet; it will be created with the first explicitly approved full-screen baseline. Approved baselines are **never** overwritten automatically.
- `bun run test:visual:compare` compares live renders against shell references and explicitly approved screen baselines.

## 10. Engineering checkpoint 1.2.3

The reviewed shell keeps the Studio proportions, typography, navigation and palettes. Cosmetic refinements are deferred. Before changing a shared token, check affected screens in RTL, increased text size and both mobile and desktop layouts. Theme files must preserve independent operational status and frequency tokens.

Four technical reference crops in `visual-review/shell/` cover the desktop header, expanded sidebar, mobile header and bottom navigation. Full-screen approval remains separate. A reference crop records the reviewed layout for regression detection. It does not approve the entire screen. Update references only after reviewing the change. Never copy a whole candidate directory into approved.

Run only a focused local check on what changed (`bun run typecheck` or a single relevant test); the full unit and component test suite runs in CI on every push and PR to `main`. Run `bun run test:e2e`, `bun run test:visual` and `bun run test:visual:compare` only when the user explicitly asks, as part of an approved visual-review round. When they run, capture and comparison share the same scenarios, local fonts, fixed test instant and reduced motion. Use the same Chromium build and Linux environment for byte comparison. Inspect actual PNGs in test-results on drift. Unknown approved filenames fail the comparison. The full-screen status is skipped until there are explicitly approved files.
