# MECHANIX

**פורטל ניהול ותחזוקת מערכות אלקטרו־מכניות**

פורטל תפעולי בעברית ו־RTL מובנה לניהול ציוד אלקטרו־מכני, תחזוקה מונעת, ביקורות, תיעוד טכני ופעולות שוטפות במחלקת שירותים טכניים בבית חולים.

- **סביבת ייצור:** https://mechanix.barzilai.workers.dev/
- **מאגר רשמי:** https://github.com/Galardius/MECHANIX
- **אבן דרך נוכחית:** Milestone 1.9 (שלב 3 במפת הדרכים — שילוב `@clerk/react` מותנה, מסך כניסה רשמי ב־RTL, מיפוי זהות מקומי אידמפוטנטי ותהליך פיתוח מקומי; **מצב הדגמה נשאר ברירת המחדל**)

> **הבהרה:** הגרסה הפעילה ב־UI ממשיכה לפעול במצב **הדגמה מבודד וסינתטי בלבד** כברירת מחדל. שילוב `@clerk/react@6.22.4` מותקן ופועל באופן מותנה רק כאשר `VITE_AUTH_MODE=clerk`. **טרם בוצע אימות חי מקצה לקצה מול Clerk Development instance** והייצור אינו מחובר ל־Clerk.

---

## 1. מצב מימוש נוכחי

### מיושם ופעיל (מבוסס נתוני הדגמה מבודדים)
- מעטפת יישום RTL מאושרת (`AppShell`): סרגל צד ימני מתקפל (`232px` / `64px`), כותרת עליונה דביקה (`64px` דסקטופ / `56px` + שורת חיפוש מתקפלת מובייל), מגירת ניווט ניידת (`≤ 320px`) וסרגל ניווט תחתון (`64px + safe-area`).
- 4 ערכות צבע (`Mechanix Blue`, `Ice Blue`, `Graphite`, `Neutral`), מצבי `light` / `dark` / `system`, צפיפות ממשק (`compact` / `default` / `comfortable`), גודל טקסט (`small` / `default` / `large`) והפחתת תנועה — נשמרים בנפרד תחת `mechanix_2_ui_prefs_v1`.
- **דף הבית (`/`)**: פעולות מהירות, סקירת משימות לפי טווח (היום/שבוע/חודש/שנה), התראות תפעוליות וביקורות קרובות, עם מצבי טעינה/ריק/שגיאה וניסיון חוזר.
- **חיפוש גלובלי (`Ctrl+K`) וסורק QR הדגמה**: אפס התאמות חוסמות מעבר; ריבוי התאמות מחייב בחירה מפורשת (ללא fallback שקט).
- **קטלוג ציוד (`/equipment`, `/equipment/$id`)**: סינון מרובה, שמירת פרמטרים ב־URL ותמיכה ב־Back/Forward, טבלה למסך רחב וכרטיסים למובייל, מגירת פרטים (`Sheet`) והבחנה בין רשומה ליחידות פיזיות.
- **תצוגה מקדימה לביקורת (`/inspections`)**: טפסים עם `React Hook Form` + `Zod`, שמירה/שחזור טיוטות מבודדות (`mechanix_2_demo_inspection_drafts_v1`), הגנה על מעבר ציוד/תבנית/URL עם שינויים שלא נשמרו, אכיפת אי־השלמה של כל־NA, והפרדה מפורשת בין תוצאה (`בוצעה עם ליקויים`) לבין חתימה (`חתום ומתויק`).
- **הגדרות, מראה, התראות ופרופיל (`/settings`, `/settings/appearance`, `/notifications`, `/profile`, `/login`)**: החלפת פרופיל הדגמה להדגמת הפרדת העדפות (ללא אימות אמיתי).
- **טעינה עצלה ברמת נתיב (`React.lazy`)**: דף הבית נטען מיידית, ושאר המסכים נטענים לפי דרישה.

### מסכי placeholder שטרם מומשו
- `/maintenance` — לוח טיפולים חודשי/שנתי והדפסת A4 לרוחב (מתוכנן לשלב 4)
- `/tasks` — משימות מתקנות, אישור סגירה והחזרה לשירות (מתוכנן לשלב 5)
- `/knowledge` — ספר תקלות (כולל `parts`), מדריכים ומסמכים (מתוכנן לשלב 6)
- `/contacts` — אלפון מחלקות, ספקים ואישורים שנתיים (מתוכנן לשלב 6)
- `/reports` — דוחות תחזוקה, ביקורות וליקויים (מתוכנן לשלב 6)

### שלב 3 — מומש ומאומת מקומית בלבד
- **ניהול מושבים והקשחה (Milestone 1.6):** עדכון אטומי ומרוכז של `last_seen_at` ו־`idle_expires_at` תוך אימות מחדש של פעילות משתמש/תפקיד/יחידה ומניעת רגרסיה מקבילית, שמירת תפוגה מוחלטת (`expires_at`), ו־CSRF קשור למושב (SHA-256 + השוואה קבועת־זמן + בדיקת `Origin` ותיעוד דחיות).
- **תשתית אימות בלתי־תלויה בספק זהות (Milestone 1.7):** חוזה `IdentityProvider` מוכן ל־SSO/OIDC, מחזור חיי מושבים מלא ב־`AuthService` ו־`D1SessionRepository` (יצירה, רוטציה אטומית, `logout`, ביטול יחיד/מלא, השבתת משתמש, העברת יחידה ושינוי תפקיד עם ביטול מושבים אטומי ויומן ביקורת מלא), וספק בדיקות סינתטי החסום מחוץ ל־`appEnv="test"`.
- **שילוב Clerk ומיפוי זהויות תלוי־ספק (Milestone 1.8):** מתאם `ClerkIdentityProvider` עם `@clerk/backend` ו־`@clerk/hono`, מיגרציה תוספתית `0002` לטבלת `user_identities` (`provider_id`, `issuer`, `subject`) וסנכרון ביטול מושבים למניעת שחזור שקט מאותו `sid`, תצורה fail-closed עם `.env.example`, מדיניות `invite_only` / `email_password`, ומדריך הגדרה מלא תחת `docs/auth/clerk-setup.md`. **אימות חי מול Clerk טרם בוצע.**
- **שילוב Frontend ומסך כניסה רשמי (Milestone 1.9):** התקנת `@clerk/react@6.22.4` עם אתחול מותנה של `ClerkProvider` (`AuthProvider` בלתי־תלוי בספק), הגנת נתיבים (`AuthGuard`) עם שימור `returnTo` בטוח ומניעת לולאות הפניה/הבזק תוכן, מניעת כפילות בקשות `exchange`, סנכרון יציאה/ביטול בין לשוניות (`BroadcastChannel`), ניקוי מטמון `QueryClient` ביציאה/החלפת זהות תוך שימור מפתחות דמו מבודדים, מסך כניסה עברי RTL מאושר (`/login`) הכולל אימות דו־שלבי/`client_trust` ואיפוס סיסמה, proxy פיתוח `/api` ב־`vite.config.ts`, וכלי מיפוי זהות מקומי אידמפוטנטי (`scripts/map-local-identity.mjs`). **אימות חי מול Clerk טרם הושלם.**
- **RBAC ובידוד יחידות:** בדיקה מלאה מול `role_permissions` במסד לכל 4 התפקידים (`viewer`, `technician`, `manager`, `admin`), תיעוד דחיות גישה חוצות־יחידה ב־`audit_logs`, ושלוש מיגרציות SQL מקומיות.
- **עימוד וחיפוש מלאים:** עימוד עמודי ציוד מעבר ל־100 רשומות וחיפוש QR מעבר ל־25 התאמות ב־`ApiMechanixService` (ללא כפילויות וללא fallback שקט לדמו), והגנת `ESCAPE '\'` לתווים `%`, `_` ו־`\`.
- **אוטומציה ו־CI:** פקודת `bun run check:recovery` כלולה ב־`bun run check` וב־Oxlint, ו־workflow קריאה בלבד `.github/workflows/ci.yml` ל־PR (ללא פריסה או סודות).

### ממתין לתשתית מרוחקת ולהחלטות בעל מוצר
- הקשחת **Clerk Development instance** הקיימת ע״י בעל המוצר (מעבר `sign_up_mode` מ־`public` ל־`invite_only`, אימות אסטרטגיות כניסה, והזמנת משתמש בדיקה סינתטי — לפי `docs/auth/clerk-setup.md`), מילוי `.env.local` / `.dev.vars`, וביצוע אימות חי מקצה לקצה.
- חשיפת webhook מאומת Svix לסנכרון ביטולי ספק, הגבלת קצב (`rate limiting`), והכרעה סופית על מדיניות מושבים בהעברת יחידה (`sessions`/`users`) ו־MFA בתשלום לייצור.
- הקמת סביבת בדיקות/D1/R2 מאושרת, הרצת מיגרציות מרוחקות, תרגול גיבוי ושחזור מבודד בסביבה מרוחקת, וחיבור API לייצור.
- ייבוא מבוקר של נתוני מקור לאחר השלמת התאמת הנתונים (שלב 4).

---

## 2. טכנולוגיות ודרישות סביבה

- **Runtime / Package Manager:** Node.js (`>= 22`, ראה `.node-version`: `22.24.0`), **Bun** (`bun.lock` הוא קובץ הנעילה היחיד)
- **Frontend:** React 19, TypeScript (strict), Vite 8, Tailwind CSS v4, רכיבי shadcn/ui מקומיים, Radix UI, Lucide React (`strokeWidth={1.75}`)
- **Routing / Data / Forms:** TanStack Router, TanStack Query, TanStack Table, React Hook Form, Zod, date-fns
- **Fonts (אחסון מקומי מלא, ללא CDN):** Heebo Variable, JetBrains Mono Variable, Play (700 ללוגוטייפ `MECHANIX`)
- **Quality & Testing:** Vitest, React Testing Library, Playwright, axe-core, Oxlint, Stylelint, סקריפט ממשל עיצוב ייעודי (`scripts/design-governance-check.mjs`)

---

## 3. התקנה והרצה מקומית

```bash
bun install --frozen-lockfile
bun run dev
```

שרת הפיתוח עולה כברירת מחדל בפורט `3000`. עמוד קטלוג הרכיבים (`/dev/design-system`) זמין **במצב פיתוח בלבד** ונחתך לחלוטין מבניית הייצור.

### פקודות בדיקה ובנייה

| פקודה | מטרה |
| --- | --- |
| `bun run typecheck` | בדיקת טיפוסים מלאה (`tsc --noEmit`) |
| `bun run lint` | הרצת Oxlint (כולל `scripts/check-local-recovery.mjs`) |
| `bun run lint:css` | הרצת Stylelint על `src/styles/**/*.css` |
| `bun run check:design` | ממשל מערכת עיצוב (RTL, טוקנים, צבעים, גופנים, בידוד `dist/`) |
| `bun x drizzle-kit check` | בדיקת עקביות מיגרציות Drizzle |
| `bun run test` | בדיקות יחידה, רכיבים וממשל (Vitest) |
| `bun run check:recovery` | תרגול גיבוי ושחזור SQLite סינתטי ומבודד |
| `bun run build` | בניית ייצור לתיקיית `dist/` |
| `bun run check` | הרצת כל בדיקות הליבה ברצף (כולל `check:recovery`) |
| `bun run test:e2e` | בדיקות רספונסיביות (8×9), פונקציונליות ו־axe-core (Playwright) |
| `bun run test:visual` | יצירת צילומי מועמדים ב־`visual-review/candidates/` |
| `bun run test:visual:compare` | השוואה בייט־לבייט מול צילומי ייחוס של המעטפת ו־`approved/` |
| `bun run audit:equipment <path>` | ביקורת קריאה בלבד של קובץ מקור / JSON ציוד ומחלקות |
| `bun run db:generate` | יצירת מיגרציות SQL מקומיות מ־`server/db/schema.ts` לתיקיית `drizzle/` |
| `bun run db:map-identity` | מיפוי זהות חיצונית סינתטית למשתמש בדיקה פעיל במסד SQLite מקומי (אידמפוטנטי, ללא `--remote`) |

> **תשתית Backend מקומית (שלב 3 — Milestone 1.9):** קוד ה־API (`server/`), סכמת Drizzle ותצורת הפיתוח הנפרדת (`wrangler.dev.jsonc`) נועדו לפיתוח ובדיקה מקומיים בלבד. שרת הפיתוח של Vite מעביר בקשות `/api` אל `http://127.0.0.1:8787` (`MECHANIX_API_PROXY_TARGET`) תוך שימור `Origin` עבור בדיקות CSRF ו־`CLERK_AUTHORIZED_PARTIES`. קובץ הייצור `wrangler.jsonc` לא שונה.

> **הערה להשוואה חזותית בלינוקס:** צילומי הייחוס ב־`visual-review/shell/` נוצרו עם החלקת גופנים בגווני אפור (`rgba=none`). בסביבות Linux שמפעילות `10-sub-pixel-rgb.conf` כברירת מחדל, עלול להופיע הפרש subpixel anti-aliasing סביב טקסטים גם ללא שינוי UI. ראה פירוט ב־`DESIGN_TOKENS.md`.

---

## 4. מבנה המאגר

```text
.
├── .github/workflows/ci.yml        # בדיקות PR מינימליות לקריאה בלבד (ללא פריסה)
├── AGENTS.md                       # כללי עבודה מחייבים לסוכנים ומפתחים
├── README.md                       # מסמך זה
├── ARCHITECTURE_AND_DATA.md        # ארכיטקטורה, גבולות מודולים ומפת נתונים
├── DESIGN_TOKENS.md                # חוזה העיצוב, טוקנים וממשל חזותי
├── server/                         # תשתית Backend מקומית (Hono, Drizzle D1, Auth/RBAC, Audit)
├── drizzle/                        # מיגרציות SQLite/D1 מקומיות ו-meta snapshots
├── shared/                         # דומיין טהור, קבועים, טיפוסים וסכמות Zod
│   ├── constants/
│   ├── domain/
│   ├── schemas/
│   └── types/
├── src/
│   ├── app/providers/              # ThemeProvider, AuthProvider ו־AppProviders
│   ├── components/                 # ui/, auth/, common/, feedback/, forms/, navigation/, tables/
│   ├── features/                   # מודולים לפי תחום (auth, dashboard, equipment, inspections, notifications, settings, dev)
│   ├── hooks/                      # hooks משותפים (useDemoData, useMediaQuery)
│   ├── layouts/                    # AppShell
│   ├── routes/                     # TanStack Router עם טעינה עצלה לנתיבים משניים
│   ├── services/                   # חוזה MechanixDataService, יישום הדגמה, לקוח API ו־authClient
│   └── styles/                     # tokens, typography, shadows, animations, status, 4 themes
├── scripts/
│   ├── design-governance-check.mjs # בדיקת ממשל מערכת העיצוב ובידוד dist/
│   ├── check-local-recovery.mjs    # תרגול גיבוי ושחזור SQLite סינתטי ומבודד
│   ├── map-local-identity.mjs      # מיפוי זהות חיצונית סינתטית למשתמש מקומי פעיל
│   └── audit-equipment.ts          # ביקורת קריאה בלבד להתאמת נתוני ציוד
├── wrangler.dev.jsonc              # תצורת Worker/D1/R2 לפיתוח מקומי בלבד (ללא פריסה)
├── wrangler.jsonc                  # תצורת ייצור פעילה (ללא שינוי)
├── tests/
│   ├── unit/                       # בדיקות דומיין, קטלוג, טיוטות, Backend ואימות
│   ├── components/                 # בדיקות אינטראקציה, ערכות נושא, אימות ונגישות
│   └── e2e/                        # מטריצת רספונסיביות, axe-core ובדיקות חזותיות
├── visual-review/
│   └── shell/                      # 4 צילומי ייחוס טכניים למעטפת
└── docs/
    ├── auth/clerk-setup.md         # מדריך אימות, הגדרת Clerk פיתוח ומיפוי זהויות
    ├── design-system/DESIGN_CONTRACT.md
    ├── data/equipment-reconciliation.md
    └── archive/aistudio/           # תיעוד היסטורי בלבד (מחוץ ל-public/ ו-dist/)
```

---

## 5. פריסה ותשתית

- `main` מחובר לבנייה ופריסה אוטומטית של **Cloudflare Workers** (`https://mechanix.barzilai.workers.dev/`), המגישה את קבצי `dist/` במצב SPA (`not_found_handling: "single-page-application"`).
- קובץ `wrangler.jsonc` שומר כרגע על השם ההיסטורי `"electrocore"`. אין לשנות אותו ללא אימות הגדרות ה־Worker הפעיל ואישור מפורש מבעל המוצר.
- הענף `backup/pre-rebuild-7630c97` נשמר כגיבוי היסטורי של האפליקציה הקודמת ואין לשנותו או למחוק אותו.

---

## 6. מפת דרכים (Master Roadmap)

| שלב | תכולה | מצב |
| --- | --- | --- |
| שלב 0 | שימור, הקמת מאגר ונקודות שחזור | הושלם |
| שלב 1 | יסודות אפליקציה, מעטפת RTL, מערכת עיצוב, דף בית והדגמה אינטראקטיבית | הושלם |
| שלב 2 | אישור עיצוב, ייצוב הנדסי, רגרסיה חזותית וממשל עיצוב | תשתית מוזגה, אישור חזותי מלא עדיין פתוח |
| שלב 3 | תשתית Backend, אימות, הרשאות, audit logs, מיגרציות וגיבויים | **בתהליך (Milestone 1.9 — אימות חי מול Clerk ממתין)** |
| שלב 4 | ציוד, מיקומים ולוח תחזוקה מונעת עם נתוני מקור מותאמים | הכנה לקריאה בלבד |
| שלב 5 | ביקורות, משימות, התראות, פעולות מתקנות והחזרה לשירות | מתוכנן |
| שלב 6 | מאגר ידע, ספקים, אנשי קשר, מסמכים, דוחות, הגדרות ויכולות offline | מתוכנן |
| שלב 7 | פיילוט מבוקר, בדיקות על מכשירים אמיתיים וקליטה תפעולית | מתוכנן |

---

## 7. מגבלות ידועות ופערים פתוחים

- הממשק פועל עם נתוני הדגמה. אין עדיין התחברות אמיתית או חיבור למסד ייצור.
- אישור חזותי של מסכים מלאים (`visual-review/approved/`) טרם ניתן — קיימים 4 צילומי ייחוס למעטפת בלבד.
- פער נתוני מקור (החלטה 6): `AC-DN-01` ו־`AC-DN-02` אינם מתוזמנים; ההתייחסות ההיסטורית ל־13 פריטים לא מתוזמנים דורשת בירור; הקישור `sch-25` → `ELV-MAIN` → `hoists` מחייב בדיקה מקצועית.
- שינויים קוסמטיים מינוריים נדחו בכוונה לאבן דרך מאוחרת יותר.

---

## 8. תחילת עבודה בסשן פיתוח חדש

1. קראו את `AGENTS.md`, `ARCHITECTURE_AND_DATA.md` ו־`DESIGN_TOKENS.md`.
2. בדקו `git status`, `git fetch origin` ופתחו ענף ייעודי מ־`origin/main`.
3. הריצו `bun install --frozen-lockfile && bun run check` לאימות מצב בסיס.
4. פעלו לפי כלל ההחלטות של מערכת העיצוב לפני כל שינוי UI.
