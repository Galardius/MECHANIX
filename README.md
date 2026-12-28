# MECHANIX

**פורטל ניהול ותחזוקת מערכות אלקטרו־מכניות**

פורטל תפעולי בעברית ו־RTL מובנה לניהול ציוד אלקטרו־מכני, תחזוקה מונעת, ביקורות, תיעוד טכני, דוחות ניהוליים ופעולות שוטפות במחלקת שירותים טכניים בבית חולים.

- **סביבת ייצור:** https://mechanix.barzilai.workers.dev/
- **מאגר רשמי:** https://github.com/Galardius/MECHANIX
- **אבן דרך נוכחית:** Batch 5A — תשתית Backend ו־D1 לליבת הפיילוט (מיגרציה `0003`, 8 טבלאות ליבה, נתיבי `/api/v1/*`, וחיבור `ApiMechanixService` + `providerFactory`); **מצב `demo` נשאר ברירת המחדל** עד לחיבור Staging/D1 מרוחק.

> **הבהרה:** הגרסה הפעילה ב־UI ממשיכה לפעול במצב **נתוני הדגמה מבודדים וסינתטיים בלבד** (`VITE_DATA_MODE=demo`, `mechanix_2_demo_ops_v1`) כברירת מחדל. כאשר `VITE_DATA_MODE=api` מופעל במפורש — **אין fallback שקט לדמו** בשום מצב. שילוב `@clerk/react@6.22.4` מותקן ופועל באופן מותנה רק כאשר `VITE_AUTH_MODE=clerk`. **טרם בוצע אימות חי מקצה לקצה מול Clerk Development instance**, טרם הוקם אחסון Cloudflare R2, והייצור אינו מחובר ל־Clerk או ל־D1.

---

## 1. מצב מימוש נוכחי

### מיושם ופעיל (מבוסס שכבת `MechanixDataService` אחודה ונתוני הדגמה מבודדים — `mechanix_2_demo_ops_v1`)
- מעטפת יישום RTL מאושרת (`AppShell`): סרגל צד ימני מתקפל (`232px` / `64px`), כותרת עליונה דביקה (`64px` דסקטופ / `56px` + שורת חיפוש מתקפלת מובייל), מגירת ניווט ניידת (`≤ 320px`) וסרגל ניווט תחתון (`64px + safe-area`).
- 4 ערכות צבע (`Mechanix Blue`, `Ice Blue`, `Graphite`, `Neutral`), מצבי `light` / `dark` / `system`, צפיפות ממשק (`compact` / `default` / `comfortable`), גודל טקסט (`small` / `default` / `large`) והפחתת תנועה — נשמרים בנפרד תחת `mechanix_2_ui_prefs_v1`.
- **דף הבית (`/`)**: פעולות מהירות, סרגל סיכומים חי (היום/שבוע/חודש/ציוד פעיל), חיפוש ציוד מהיר ואיתור QR, משימות ופעילויות לפי טווח זמן, התראות תפעוליות וטיפולים קרובים — כולם נגזרים ממקור נתונים חי ואחיד עם מצבי טעינה/ריק/שגיאה וניסיון חוזר.
- **חיפוש גלובלי (`Ctrl+K`) וסריקת QR מבוססת מצלמה (`QrScannerDialog`, `src/lib/qrCamera.ts`)**:
  - הפעלת מצלמה אמיתית עם בקשת הרשאה מפורשת, העדפת מצלמה אחורית במובייל (`facingMode: environment`), תמיכה במצלמת דסקטופ ובחירת מצלמה, הפעלה/עצירה ושחרור מובטח של משאבי מצלמה בסגירה או יציאה.
  - פענוח QR בזמן אמת (`jsqr`), חלופת הזנה ידנית מלאה, ואיתור ציוד לפי `eqId`, `qrCode`, `assetNumber` ו־`serialNumber`.
  - טיפול מפורש באפס התאמות (חסימה והודעה ללא fallback שקט) וריבוי התאמות (בחירה מפורשת), ניווט ישיר לכרטיס הציוד.
  - **יצירת QR ותוויות זיהוי להדפסה (`EquipmentQrLabelDialog`)**: יצירת קוד QR יציב ללא מידע רגיש (`shared/domain/qrPayload.ts` + `qrcode`), הורדת SVG ותווית זיהוי מותאמת להדפסה מתוך כרטיס הציוד ומגירת הפרטים.
- **ניהול ציוד, מחלקות/מיקומים וקטגוריות (`/equipment`, `/equipment/$id`)**: CRUD מתמשך מלא ל־`Admin` בלבד (הוספה, עריכה, ארכוב ושחזור ללא מחיקה לצמיתות), ולידציית Zod ומניעת כפילויות (`eqId`, `qrCode`, `serialNumber`, `assetNumber`), סינון מרובה ושמירת פרמטרים ב־URL (`Back`/`Forward`), טבלה למסך רחב וכרטיסים למובייל, מגירת פרטים (`Sheet`), ציוד בודד מול קבוצה עם כמות פיזית, סנכרון שינויי מיקום/קטגוריה, תזמונים משויכים מרובים, מסמכים טכניים מקושרים והיסטוריית ציוד (ביקורות חתומות, פעולות מתקנות ואירועי החזרה לשירות).
- **לוח תחזוקה מונעת (`/maintenance`)**: לוח חודשי אינטראקטיבי (ואג׳נדה במובייל), מטריצה שנתית של 12 חודשים, רשימת תזמונים, ניווט חודש ושנה, תדירויות (חודשי/תלת־חודשי/שנתי/חריג), מדיניות `fixed_calendar` / `floating`, אחריות פנימית מול גורם חוץ, ריבוי תזמונים לציוד, הוספה/עריכה/ארכוב/שחזור ל־`Admin`, הדפסת A4 לרוחב והפרדה קשיחה מביצוע.
- **ביקורות, תבניות ודוחות A4 (`/inspections`)**: ניהול תבניות ביקורת ל־`Admin` בלבד עם מהדורות (`version`) שאינן משנות דוחות היסטוריים; טפסים עם `React Hook Form` + `Zod`, שמירה/שחזור טיוטות מבודדות (`mechanix_2_demo_inspection_drafts_v1`), הגנה על מעבר ציוד/תבנית/URL עם שינויים שלא נשמרו, אכיפת אי־השלמה של כל־NA, הפרדה מפורשת בין תוצאה (`בוצעה עם ליקויים`) לבין חתימה (`חתום ומתויק`), אימות אטומי של שיוך הציוד והתזמון הפעיל (`submitSignedInspection`), צילום מצב היסטורי בלתי ניתן לשינוי ודוחות ביקורת A4 להדפסה.
- **משימות, פעולות מתקנות והחזרה לשירות (`/tasks`)**: פתיחה אוטומטית של פעולה מתקנת והתראה פעילה ב־`בוצעה עם ליקויים`, סינוני טווח זמן ואיחור, עריכת פרטי משימה והערות טיפול, היסטוריית טיפול מלאה, אישור סגירה מורשה (`manager`/`admin`), והחזרה לשירות מפורשת ונפרדת בצירוף נימוק (ללא שינוי סטטוס אוטומטי בחתימה או סגירה).
- **מאגר ידע וספר תקלות (`/knowledge`)**: יצירה, עריכה, ארכוב ושחזור (ללא מחיקה לצמיתות), קודי שגיאה, שיוך לציוד ולמשפחות, סימפטומים, גורמים אפשריים, שלבי אבחון, הנחיות פתרון מאושרות, הפניות למסמכים טכניים והצגה מחייבת ובולטת של חלקי חילוף (`parts`).
- **תשתית ניהול מסמכים טכניים (`/documents`)**: ניהול מטא־דאטה מלאה (כותרת, קטגוריה, קוד הפניה, מהדורה, תאריך, תיאור, קישור לציוד ולספק, הפניה חיצונית, ארכוב ושחזור, חיפוש וסינון רב־ממדי, וקישור מתוך החיפוש הגלובלי). מבוסס על ממשק אחסון עצמאי (`DocumentStorageAdapter` ב־`src/services/documentStorage.ts`) המוכן לחיבור Cloudflare R2 עתידי — **ללא שמירת קבצים בינאריים ב־`localStorage` וללא הדמיית העלאה מוצלחת**.
- **אנשי קשר, ספקים ואישורים שנתיים (`/contacts`, `/notifications`)**: מחלקות פנימיות, נותני שירות וספקי חוץ, חיוג ישיר (`tel:`) ודוא״ל (`mailto:`), שיוך לציוד ותאריכי הסכמי שירות, CRUD ל־`Admin` (ארכוב/שחזור), מעקב אישורי ספקים עם חלון התראה של 45 ימים כברירת מחדל (טווח 1–365), אימות מפורש ע״י מנהל בלבד, וסימון התראות כנקראות מבלי לסגור ליקויים פתוחים.
- **דוחות ניהוליים וייצוא (`/reports`)**: 11 דוחות ניהוליים מלאים המחושבים בזמן אמת מהמאגר המאוחד (`shared/domain/reports.ts`) ללא נתונים מפוברקים או אחוזי השלמה מדומים:
  1. מלאי ציוד לפי מחלקה
  2. מלאי ציוד לפי משפחה
  3. כמויות פיזיות מול ספירת רשומות במסד הנתונים
  4. תוכנית תחזוקה חודשית
  5. תוכנית תחזוקה שנתית (מטריצת 12 חודשים)
  6. טיפולים קרובים וטיפולים באיחור
  7. ביקורות שהושלמו ונחתמו
  8. ביקורות עם ליקויים (`בוצעה עם ליקויים`)
  9. פעולות מתקנות פתוחות
  10. סטטוס תפעולי של הציוד (`active` / `maintenance` / `down`)
  11. אישורי ספקים המתקרבים לפקיעה / שפגו
  - סינון לפי טווח תאריכים, מחלקה, ציוד ספציפי, חודש ושנה.
  - ייצוא CSV תואם עברית (UTF-8 BOM), ייצוא XLSX מרובה־גיליונות RTL (`shared/domain/spreadsheetExport.ts`), הגנה מלאה מהזרקת נוסחאות בגיליונות (CWE-1236), ופריסת הדפסת PDF/A4 (לאורך ולרוחב) ידידותית להדפסה בשחור־לבן.
- **ניהול והגדרות מערכת, ייבוא מבוקר, גיבוי מקומי ופרופיל (`/settings`, `/settings/appearance`, `/profile`, `/login`)**:
  - מרכז ניהול מאוחד העושה שימוש חוזר במסכי הניהול הקיימים (מחלקות ומיקומים, קטגוריות ומשפחות, תבניות ביקורת, תזמוני תחזוקה, ספקים ואנשי קשר, מסמכים טכניים ומראה ותצוגה) עם ספירות חיות וללא שכפול ממשקי CRUD.
  - ניהול העדפות התראות וחלון תזכורת פקיעת אישורי ספקים (`1–365` ימים) בכפוף ל־RBAC.
  - **ייבוא נתונים מבוקר (`Admin` בלבד — `DataImportSection`)**: ייבוא CSV תואם עברית ל־6 ישויות (ציוד, מחלקות, מיקומים, קטגוריות, תזמוני תחזוקה, ספקים ואנשי קשר) עם תבניות להורדה, מיפוי עמודות, תצוגה מקדימה ומאומתת, זיהוי כפילויות וקשרים חסרים, הסבר שגיאות לפי שורה, אישור מפורש וייבוא אטומי עם Rollback. לעולם אינו דורס רשומות קיימות בשקט ולעולם אינו יוצר תזמוני תחזוקה אוטומטית.
  - **גיבוי ושחזור מקומי של נתוני הדגמה (`Admin` בלבד — `BackupRestoreSection`)**: ייצוא JSON מנוהל גרסה עם סיכום ביקורת שלמות (checksum) והסרת סודות/אישורים/טוקנים, הבחנה מפורשת מגיבוי ייצור, בדיקת סכמה ושלמות, תצוגה מקדימה של ספירות לפי ישות, גיבוי אוטומטי של המצב הנוכחי לפני החלפה, אישור מפורש, שחזור אטומי ותאימות לאחור מלאה לנתוני Batch 1 ו־Batch 2.
  - החלפת פרופיל הדגמה ב־`/profile` (מוסתרת אוטומטית במצב אימות `clerk`).
- **הפרדה ארכיטקטונית אחודה**: אפס ייבואים ישירים של `demoOperationalStore` מתוך `src/features/`, `src/components/` ו־`src/layouts/` (נאכף בבדיקת רגרסיה אוטומטית) — כל הגישה התפעולית עוברת דרך `MechanixDataService`.
- **טעינה עצלה ברמת נתיב (`React.lazy`)**: דף הבית נטען מיידית, ושאר המסכים (כולל `/maintenance`, `/tasks`, `/knowledge`, `/documents`, `/contacts`, `/reports`, `/settings`, `/login`) נטענים לפי דרישה.

### שלב 3 — מומש ומאומת מקומית בלבד (נשמר 100% מ־`main` ללא שינוי)
- **ניהול מושבים והקשחה (Milestone 1.6):** עדכון אטומי ומרוכז של `last_seen_at` ו־`idle_expires_at` תוך אימות מחדש של פעילות משתמש/תפקיד/יחידה ומניעת רגרסיה מקבילית, שמירת תפוגה מוחלטת (`expires_at`), ו־CSRF קשור למושב (SHA-256 + השוואה קבועת־זמן + בדיקת `Origin` ותיעוד דחיות).
- **תשתית אימות בלתי־תלויה בספק זהות (Milestone 1.7):** חוזה `IdentityProvider` מוכן ל־SSO/OIDC, מחזור חיי מושבים מלא ב־`AuthService` ו־`D1SessionRepository` (יצירה, רוטציה אטומית, `logout`, ביטול יחיד/מלא, השבתת משתמש, העברת יחידה ושינוי תפקיד עם ביטול מושבים אטומי ויומן ביקורת מלא), וספק בדיקות סינתטי החסום מחוץ ל־`appEnv="test"`.
- **שילוב Clerk ומיפוי זהויות תלוי־ספק (Milestone 1.8):** מתאם `ClerkIdentityProvider` עם `@clerk/backend` ו־`@clerk/hono`, מיגרציה תוספתית `0002` לטבלת `user_identities` (`provider_id`, `issuer`, `subject`) וסנכרון ביטול מושבים למניעת שחזור שקט מאותו `sid`, תצורה fail-closed עם `.env.example`, מדיניות `invite_only` / `email_password`, ומדריך הגדרה מלא תחת `docs/auth/clerk-setup.md`. **אימות חי מול Clerk טרם בוצע.**
- **שילוב Frontend ומסך כניסה רשמי (Milestone 1.9 / 1.9.1):** התקנת `@clerk/react@6.22.4` עם אתחול מותנה של `ClerkProvider` (`AuthProvider` בלתי־תלוי בספק), הגנת נתיבים (`AuthGuard` על כל הנתיבים המוגנים כולל `/documents`) עם שימור `returnTo` בטוח ומניעת לולאות הפניה/הבזק תוכן, מניעת כפילות בקשות `exchange`, סנכרון יציאה/ביטול בין לשוניות (`BroadcastChannel`), ניקוי מטמון `QueryClient` ביציאה/החלפת זהות תוך שימור מפתחות דמו מבודדים, מסך כניסה עברי RTL מאושר (`/login`) הכולל אימות דו־שלבי/`client_trust` ואיפוס סיסמה, proxy פיתוח `/api` ב־`vite.config.ts`, וכלי מיפוי זהות מקומי אידמפוטנטי (`scripts/map-local-identity.mjs`). **אימות חי מול Clerk טרם הושלם.**
- **RBAC ובידוד יחידות:** בדיקה מלאה מול `role_permissions` במסד לכל 4 התפקידים (`viewer`, `technician`, `manager`, `admin`), תיעוד דחיות גישה חוצות־יחידה ב־`audit_logs`, וארבע מיגרציות SQL מקומיות (`0000`, `0001`, `0002`, `0003`).
- **תשתית Backend ו־D1 לליבת הפיילוט (Batch 5A — מומש מקומית):**
  - מיגרציה תוספתית `0003` המוסיפה 8 טבלאות ליבה (`maintenance_schedules`, `inspection_templates`, `signed_inspections` append-only ללא FK מעגלי, `corrective_actions`, `corrective_action_history`, `return_to_service_logs`, `operational_alerts`, `alert_reads`) ואינדקסי ייחודיות `(unit_id, serial_number)` ו־`(unit_id, asset_number)` ב־`equipment`.
  - נתיבי Hono API (`/api/v1/*`) מלאים לציוד ו־QR (`GET /equipment/by-qr/:code`), מיקומים, קטגוריות, תזמוני תחזוקה, תבניות ביקורת, ביקורות חתומות אטומיות (`evaluateInspectionCompletion` בצד השרת, ללא שינוי אוטומטי של `equipment.status`), פעולות מתקנות, החזרה לשירות (עם הפרדת `return_from_maintenance` / `return_from_down`), התראות (`alert_reads` נפרד מ־`is_resolved`) ומשימות נגזרות.
  - חיבור שכבת הלקוח דרך `providerFactory.ts` (`VITE_DATA_MODE=demo|api`, ללא fallback שקט במצב `api`) ו־`ApiMechanixService` כולל שליחת `X-CSRF-Token` בכל פעולת כתיבה (`POST`/`PATCH`).
- **עימוד וחיפוש מלאים:** עימוד עמודי ציוד מעבר ל־100 רשומות וחיפוש QR בצד השרת (`GET /api/v1/equipment/by-qr/:code`) ללא כפילויות וללא fallback שקט לדמו, והגנת `ESCAPE '\'` לתווים `%`, `_` ו־`\`.
- **אוטומציה ו־CI:** פקודת `bun run check:recovery` כלולה ב־`bun run check` וב־Oxlint, ו־workflow קריאה בלבד `.github/workflows/ci.yml` ל־PR (ללא פריסה או סודות).
- פירוט טבלאות Batch 5A ומודולי Batch 5B שנדחו מתועד ב־`ARCHITECTURE_AND_DATA.md` (סעיף 8).

### ממתין לתשתית מרוחקת, Batch 5B ולהחלטות בעל מוצר
- **אחסון נתונים:** הממשק פועל במצב הדגמה מקומי (`VITE_DATA_MODE=demo`, `localStorage` תחת `mechanix_2_demo_ops_v1`) ואינו מחובר עדיין ל־D1/Workers בייצור.
- **מודולי Batch 5B שנדחו:** ספר תקלות/מאגר ידע, אנשי קשר/ספקים ואישורים שנתיים, מסמכים בינאריים (Cloudflare R2), הגדרות התראה וייבוא CSV בצד השרת (מוחזרים `501 NOT_IMPLEMENTED` במצב `api`).
- הקשחת **Clerk Development instance** הקיימת ע״י בעל המוצר (מעבר `sign_up_mode` מ־`public` ל־`invite_only`, אימות אסטרטגיות כניסה, והזמנת משתמש בדיקה סינתטי — לפי `docs/auth/clerk-setup.md`), מילוי `.env.local` / `.dev.vars`, וביצוע אימות חי מקצה לקצה.
- חשיפת webhook מאומת Svix לסנכרון ביטולי ספק, הגבלת קצב (`rate limiting`), והכרעה על מדיניות MFA בתשלום לייצור.
- הקמת סביבת Staging/D1/R2 מאושרת, הרצת מיגרציות `0000`–`0003` בסביבה מרוחקת, תרגול גיבוי ושחזור מבודד, וחיבור API לייצור.
- ייבוא מבוקר של נתוני מקור לאחר השלמת התאמת הנתונים (פער 13 פריטים לא מתוזמנים ו־`ELV-MAIN`).

---

## 2. טכנולוגיות ודרישות סביבה

- **Runtime / Package Manager:** Node.js (`>= 22`, ראה `.node-version`: `22.24.0`), **Bun** (`bun.lock` הוא קובץ הנעילה היחיד)
- **Frontend:** React 19, TypeScript (strict), Vite 8, Tailwind CSS v4, רכיבי shadcn/ui מקומיים, Radix UI, Lucide React (`strokeWidth={1.75}`)
- **QR & Export:** `jsqr` (פענוח מצלמה מקומי בצד לקוח), `qrcode` (יצירת מטריצת QR ל־SVG/תוויות), ומחולל OOXML `.xlsx` / UTF-8 BOM CSV טהור ללא תלויות חיצוניות (`shared/domain/spreadsheetExport.ts`)
- **Routing / Data / Forms:** TanStack Router, TanStack Query, TanStack Table, React Hook Form, Zod, date-fns
- **Fonts (אחסון מקומי מלא, ללא CDN):** Heebo Variable, JetBrains Mono Variable, Play (700 ללוגוטייפ `MECHANIX`)
- **Quality & Testing:** Vitest, React Testing Library, Playwright, axe-core, Oxlint, Stylelint, סקריפט ממשל עיצוב ייעודי (`scripts/design-governance-check.mjs`)

---

## 3. התקנה והרצה מקומית

```bash
bun install --frozen-lockfile
bun run dev
```

שרת הפיתוח עולה כברירת מחדל בפורט `3000`. עמוד קטלוג הרכיבים (`/dev/design-system`) זמין **במצב פיתוח בלבד** ונחתך לחלוטין מבניית הייצור (`NODE_ENV=production bun run build`).

### פקודות בדיקה ובנייה

| פקודה | מטרה |
| --- | --- |
| `bun run typecheck` | בדיקת טיפוסים מלאה (`tsc --noEmit`) |
| `bun run lint` | הרצת Oxlint (כולל `scripts/check-local-recovery.mjs` ו־`scripts/map-local-identity.mjs`) |
| `bun run lint:css` | הרצת Stylelint על `src/styles/**/*.css` |
| `bun run check:design` | ממשל מערכת עיצוב (RTL, טוקנים, צבעים, גופנים, בידוד `dist/`) |
| `bun x drizzle-kit check` | בדיקת עקביות מיגרציות Drizzle |
| `bun run test` | בדיקות יחידה, רכיבים וממשל (Vitest) |
| `bun run check:recovery` | תרגול גיבוי ושחזור SQLite סינתטי ומבודד |
| `bun run build` | בניית ייצור לתיקיית `dist/` |
| `bun run check` | הרצת כל בדיקות הליבה ברצף (כולל `check:recovery`) |
| `bun run test:e2e` | בדיקות דפדפן Playwright (`responsiveAndVisual`, `loginVisualAndA11y`, `batch3Journeys`) |
| `bun run test:visual` | יצירת צילומי מועמדים ב־`visual-review/candidates/` |
| `bun run test:visual:compare` | השוואה בייט־לבייט מול צילומי ייחוס של המעטפת ו־`approved/` |
| `bun run audit:equipment <path>` | ביקורת קריאה בלבד של קובץ מקור / JSON ציוד ומחלקות |
| `bun run db:generate` | יצירת מיגרציות SQL מקומיות מ־`server/db/schema.ts` לתיקיית `drizzle/` |
| `bun run db:map-identity` | מיפוי זהות חיצונית סינתטית למשתמש בדיקה פעיל במסד SQLite מקומי (אידמפוטנטי, ללא `--remote`) |

> **תשתית Backend מקומית (שלב 3 — Milestone 1.9 / 1.9.1):** קוד ה־API (`server/`), סכמת Drizzle ותצורת הפיתוח הנפרדת (`wrangler.dev.jsonc`) נועדו לפיתוח ובדיקה מקומיים בלבד. שרת הפיתוח של Vite מעביר בקשות `/api` אל `http://127.0.0.1:8787` (`MECHANIX_API_PROXY_TARGET`) תוך שימור `Origin` עבור בדיקות CSRF ו־`CLERK_AUTHORIZED_PARTIES`. קובץ הייצור `wrangler.jsonc` לא שונה.

> **הערה להשוואה חזותית בלינוקס:** צילומי הייחוס ב־`visual-review/shell/` נוצרו עם החלקת גופנים בגווני אפור (`rgba=none`). בסביבות Linux שמפעילות `10-sub-pixel-rgb.conf` כברירת מחדל, עלול להופיע הפרש subpixel anti-aliasing סביב טקסטים גם ללא שינוי UI. ראה פירוט ב־`DESIGN_TOKENS.md`.

> **הערת סביבה ל־`vite build`:** בסביבות פיתוח שבהן `NODE_ENV=development` מוגדר גלובלית במעטפת, יש להריץ `NODE_ENV=production bun run build` כדי לוודא ש־`import.meta.env.DEV` נחתך כראוי וש־`DesignSystemPreviewPage` אינו נכלל ב־`dist/`.

---

## 4. מבנה המאגר

```text
.
├── .github/workflows/ci.yml        # בדיקות PR מינימליות לקריאה בלבד (ללא פריסה)
├── AGENTS.md                       # כללי עבודה מחייבים לסוכנים ומפתחים
├── README.md                       # מסמך זה
├── ARCHITECTURE_AND_DATA.md        # ארכיטקטורה, גבולות מודולים ומפרט אינטגרציית Backend
├── DESIGN_TOKENS.md                # חוזה העיצוב, טוקנים וממשל חזותי
├── server/                         # תשתית Backend מקומית (Hono, Drizzle D1, Auth/RBAC, Audit)
├── drizzle/                        # מיגרציות SQLite/D1 מקומיות ו-meta snapshots
├── shared/                         # דומיין טהור ללא תלות ב-React/DOM/Vite:
│   ├── constants/                  # labels, navigation
│   ├── domain/                     # clock, permissions, inspectionRules, equipmentCatalog,
│   │                               # qrPayload, reports, spreadsheetExport, dataImport,
│   │                               # demoBackup, vendorCertificates, maintenanceSchedule, sourceAudit
│   ├── schemas/                    # api, equipment, inspection, maintenance, batch2, documents
│   └── types/                      # domain
├── src/
│   ├── app/providers/              # ThemeProvider, AuthProvider ו־AppProviders
│   ├── components/                 # ui/, auth/, common/, feedback/, forms/, navigation/ (כולל QrScannerDialog), tables/
│   ├── features/                   # auth, dashboard, equipment (כולל EquipmentFormDialog, EquipmentQrLabelDialog),
│   │                               # maintenance, inspections (כולל Report/Template dialogs), tasks,
│   │                               # knowledge, documents, contacts, reports, notifications,
│   │                               # settings (כולל DataImportSection, BackupRestoreSection, ProfilePage), dev (בפיתוח בלבד)
│   ├── hooks/                      # useDemoData, useMediaQuery
│   ├── layouts/                    # AppShell
│   ├── lib/                        # qrCamera (מצלמה + פענוח jsQR + יצירת QR), utils
│   ├── routes/                     # TanStack Router עם AuthGuard וטעינה עצלה לנתיבים משניים
│   ├── services/                   # MechanixDataService, demoRepository, apiRepository, apiClient,
│   │                               # authClient, authConfig, documentStorage (R2-ready),
│   │                               # demoOperationalStore, demoInspectionDraftRepository, demoFixtures
│   └── styles/                     # tokens, typography, shadows, animations, status, globals (כולל A4 print), 4 themes
├── scripts/
│   ├── design-governance-check.mjs # בדיקת ממשל מערכת העיצוב ובידוד dist/
│   ├── check-local-recovery.mjs    # תרגול גיבוי ושחזור SQLite סינתטי ומבודד
│   ├── map-local-identity.mjs      # מיפוי זהות חיצונית סינתטית למשתמש מקומי פעיל
│   └── audit-equipment.ts          # ביקורת קריאה בלבד להתאמת נתוני ציוד
├── wrangler.dev.jsonc              # תצורת Worker/D1/R2 לפיתוח מקומי בלבד (ללא פריסה)
├── wrangler.jsonc                  # תצורת ייצור פעילה (ללא שינוי)
├── tests/
│   ├── unit/                       # דומיין, קטלוג, טיוטות, Backend/Auth/Clerk, frontendAuth, mvpModules, batch1-3Delivery
│   ├── components/                 # appFlows, authFlow, mvpFlows, batch3Flows, themeAndAccessibility
│   └── e2e/                        # responsiveAndVisual, loginVisualAndA11y, batch3Journeys, visualCandidates, visualCompare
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
| שלב 3 | תשתית Backend, אימות, הרשאות, audit logs, מיגרציות וגיבויים | **בתהליך (Milestone 1.9.1 — אימות חי מול Clerk ממתין)** |
| שלב 4 | ציוד, מיקומים ולוח תחזוקה מונעת | UI/דומיין מומשו בהדגמה (Batches 1–3); חיבור D1 ונתוני מקור מותאמים ממתין |
| שלב 5 | ביקורות, משימות, התראות, פעולות מתקנות והחזרה לשירות | UI/דומיין מומשו בהדגמה (Batches 1–3); חיבור D1 ממתין |
| שלב 6 | מאגר ידע, ספקים, אנשי קשר, מסמכים, דוחות, הגדרות ויכולות offline | UI/דומיין מומשו בהדגמה (Batches 1–3); חיבור R2/D1 ו־offline ממתין |
| שלב 7 | פיילוט מבוקר, בדיקות על מכשירים אמיתיים וקליטה תפעולית | מתוכנן |

---

## 7. מגבלות ידועות ופערים פתוחים

- הממשק פועל עם נתוני הדגמה מקומיים (`mechanix_2_demo_ops_v1`). אין עדיין התחברות חיה מול Clerk או חיבור למסד ייצור (D1/R2).
- אישור חזותי של מסכים מלאים (`visual-review/approved/`) טרם ניתן — קיימים 4 צילומי ייחוס למעטפת בלבד.
- פער נתוני מקור (החלטה 6): `AC-DN-01` ו־`AC-DN-02` אינם מתוזמנים; ההתייחסות ההיסטורית ל־13 פריטים לא מתוזמנים דורשת בירור; הקישור `sch-25` → `ELV-MAIN` → `hoists` מחייב בדיקה מקצועית.
- שינויים קוסמטיים מינוריים נדחו בכוונה לאבן דרך מאוחרת יותר.

---

## 8. תחילת עבודה בסשן פיתוח חדש

1. קראו את `AGENTS.md`, `ARCHITECTURE_AND_DATA.md` ו־`DESIGN_TOKENS.md`.
2. בדקו `git status`, `git fetch origin` ופתחו ענף ייעודי מ־`origin/main`.
3. הריצו `bun install --frozen-lockfile && bun run check` לאימות מצב בסיס.
4. פעלו לפי כלל ההחלטות של מערכת העיצוב לפני כל שינוי UI.
