# MECHANIX

מערכת לניהול תחזוקה מונעת וביקורות ציוד (עברית RTL, דסקטופ ומובייל).

## הרצה מהירה

```bash
bun install --frozen-lockfile
bun run dev        # פיתוח (http://localhost:3000)
bun run typecheck  # בדיקת טיפוסים מהירה
bun run build      # בנייה לייצור
```

בדיקות מלאות (lint, css, design governance, drizzle, unit, recovery, build) רצות אוטומטית ב־GitHub Actions (`.github/workflows/ci.yml`) בכל push ובכל PR ל־`main`. ה־CI מתקין את Bun בגרסה העדכנית (`bun-version: latest`).

## מחסנית טכנולוגית
- **Frontend:** React 19, TypeScript (strict), Vite 8, Tailwind CSS v4, shadcn/ui (`src/components/ui/`), Radix UI, Lucide React (`strokeWidth={1.75}`), TanStack Router / Query / Table, React Hook Form, Zod, date-fns.
- **Backend:** Cloudflare Workers, Hono, Drizzle ORM, D1, מתאם Clerk (`@clerk/backend`, `@clerk/hono`, `@clerk/react`).
- **מנהל חבילות:** `bun` בלבד (`bun.lock`).

## מבנה תיקיות עיקרי
- `src/` — אפליקציית ה־Frontend (מסכים, רכיבי UI משותפים תחת `src/components/`, טוקנים תחת `src/styles/`, שירותי דמו תחת `src/services/demoFixtures.ts`).
- `shared/` — לוגיקת דומיין משותפת: הרשאות (`shared/domain/permissions.ts`) ושעון מערכת יחיד (`shared/domain/clock.ts`, אזור זמן `Asia/Jerusalem`).
- `server/` — שרת Hono + Workers + שכבת DB (Drizzle).
- `drizzle/` — מיגרציות SQL.
- `tests/` — בדיקות Vitest ו־Playwright.
- `docs/` — תיעוד היסטורי/מקצועי (לא נכלל ב־`dist/`).

## עקרונות עיצוב וממשק
- כיוון: **RTL** מלא, תמיכה ב־`320px–1920px` ו־`WCAG 2.2 AA`.
- צבעים, טיפוגרפיה (`--fs-*`) ומידות מעטפת נלקחים מטוקנים סמנטיים קיימים תחת `src/styles/` ורכיבים משותפים תחת `src/components/ui/`.
- אין להציג מספרי גרסה של האפליקציה ב־UI.
- כללי עבודה ועקרונות עסקיים מחייבים מפורטים ב־[`AGENTS.md`](./AGENTS.md).

## סביבות ו־Git
- ענף ראשי: `main` (פריסה אוטומטית ב־Cloudflare Workers).
- ענף גיבוי מוגן: `backup/pre-rebuild-7630c97`.
- אחסון מקומי מבודד: `mechanix_2_ui_prefs_v1` (העדפות UI), `mechanix_2_demo_inspection_drafts_v1` (טיוטות ביקורת בדמו), ו־`mechanix_2_demo_ops_v1` (מצב תפעולי בדמו).
