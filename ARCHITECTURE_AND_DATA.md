# ARCHITECTURE_AND_DATA.md — ארכיטקטורה, גבולות מודולים ומודל נתונים

שלב 3 בתהליך. הממשק פועל בהדגמה מבודדת ותשתית השרת זמינה לפיתוח מקומי בלבד.

---

## 1. ארכיטקטורה מודולרית נוכחית (Modular Monolith — Frontend)

```text
src/routes/router.tsx        (TanStack Router — Dashboard eager, secondary routes lazy)
        │
        ▼
src/layouts/AppShell.tsx     (מעטפת RTL, סרגל צד, כותרת, ניווט תחתון, סורק QR)
        │
        ▼
src/features/*               (מודולים לפי תחום: auth, dashboard, equipment, inspections,
        │                     notifications, settings, ו-dev במצב פיתוח בלבד)
        ▼
src/components/*             (ui/, common/, feedback/, forms/, navigation/, tables/)
src/hooks/*                  (useDemoData, useMediaQuery)
        │
        ▼
src/services/*               (חוזה MechanixDataService + יישום הדגמה demoRepository
        │                     + demoInspectionDraftRepository מבודד)
        ▼
shared/*                     (דומיין טהור ללא תלות ב-React/DOM/Vite:
                              clock, permissions, inspectionRules, equipmentCatalog,
                              sourceAudit, constants, schemas, types)
```

### גבולות אחריות (Feature Boundaries)
- **`src/app/providers/`**: `AppProviders` (QueryClient, TooltipProvider, Toaster, DirectionProvider) ו־`ThemeProvider` (העדפות מראה לפי משתמש).
- **`src/components/ui/`**: רכיבי shadcn/ui מקומיים מעל Radix primitives — ללא לוגיקה עסקית או הרשאות.
- **`src/components/common|forms|tables|navigation|feedback/`**: מבני פריסה ו־UX משותפים (`PageContainer`, `PageHeader`, `PageToolbar`, `PageSection`, `ActionBar`, `DialogLayout`, `FormLayout`, `DataTable`, `LoadingState`, `EmptyState`, `ErrorState`, `StatusIndicators`).
- **`src/features/`**: כל מודול אחראי למסכים ולזרימות שלו בלבד. אין ייבוא פנימי שרירותי של קומפוננטות עסקיות ממודול אחר (למעט `AppearanceControls` המשותף למגירת המראה בכותרת ולעמוד `/settings/appearance`).
- **`src/features/dev/DesignSystemPreviewPage.tsx`**: נטען אך ורק תחת `import.meta.env.DEV` ומוסר לחלוטין מ־`dist/`.
- **`src/services/`**: שכבת הגישה לנתונים מוגדרת דרך הממשק `MechanixDataService` (`src/services/types.ts`). מימוש API נפרד קיים לצד שירות ההדגמה, כמפורט בסעיף 7.
- **`shared/`**: קוד טהור המתאים לשימוש חוזר עתידי בשרת (`Cloudflare Workers`). אין להכניס לשם `import.meta.env` או APIs של דפדפן.

---

## 2. שעון מערכת מרכזי (`shared/domain/clock.ts`)

- אזור זמן קבוע: **`Asia/Jerusalem`** (`APP_TIMEZONE`).
- תומך בהזרקת שעון דטרמיניסטי (`setClockProvider`) לבדיקות יחידה/רכיבים.
- פונקציות עיקריות: `getNow`, `getTodayIso`, `getCurrentYear`, `isValidIsoDate`, `diffDaysIso`, `addCalendarMonthsIso`, `addCalendarDaysIso`, `formatDisplayDate`, `getRelativeDueLabel`.
- כל שמירת חותמת זמן (כולל `demoInspectionDraftRepository.ts`) חייבת לעבור דרך `getNow()`.

---

## 3. בידוד אחסון מקומי (`localStorage`)

| מפתח | בעלות | תוכן | הערה |
| --- | --- | --- | --- |
| `mechanix_2_ui_prefs_v1` | `ThemeProvider` + `index.html` | `currentUserId`, `theme`, `byUser[id]` (`mode`, `palette`, `density`, `textSize`, `sidebarCollapsed`, `reducedMotion`) | מסונכרן בין לשוניות (`storage` event); לעולם אינו מכיל נתונים עסקיים |
| `mechanix_2_demo_inspection_drafts_v1` | `demoInspectionDraftRepository` | מפת טיוטות לפי `userId::templateId::eqId` (`items`, `generalNotes`, `inspectionDate`, `technicianName`, `savedAtIso`) | **אינו שומר חתימה**; שחזור טיוטה תמיד מתחיל לא חתום |

---

## 4. נתוני הדגמה (Demo Fixtures) וקשרי ישויות

- **מימוש נוכחי:** `src/services/demoFixtures.ts` מספק נתונים סינתטיים ומבודדים בלבד. אין נתוני ייצור או פרטים אישיים במאגר.
- **קטלוג ההדגמה:** מציג **11 רשומות** המייצגות **16 יחידות פיזיות** (למשל `DEMO-GRP-01` מייצג קבוצה של 6 שוטפי סירים). מפתחות ה־`familyKey` ו־`locationKey` (`shared/domain/equipmentCatalog.ts`) הם מפתחות תצוגה וסינון בלבד — הם אינם מחליפים מזהי מקור.
- **פרמטרי URL בקטלוג הציוד (`equipmentSearch` ב־`shared/schemas/equipment.ts`):** `tab`, `q`, `category`, `family`, `location`, `status` — נשמרים ומאופשרים לשיתוף וניווט Back/Forward.

### ישויות עיקריות (`shared/types/domain.ts`)
- `DemoUser` (`userId`, `username`, `fullName`, `role`, `unit`, `email`, `phone`, `isDemoAccount`)
- `EquipmentRecord` (`eqId`, `name`, `family`, `category`, `status`, `location`, `serialNumber?`, `qrCode?`, `quantity`, `recordKind`, `isUnscheduled`, `scheduleSummary?`)
- `InspectionTemplate` (`templateId`, `model`, `items[]` עם `isMandatory`, `isCritical`, `requireNaJustification`)
- `OperationalTask` (`taskId`, `title`, `dueIso`, `status`, `eqId?`, `frequency?`, `isExternalVendor?`)
- `OperationalAlert` (`alertId`, `severity`, `title`, `detail`, `targetRoute`, `createdIso`, `unread`)
- `UpcomingInspectionPreview`, `ContactPreview`, `KnowledgePreview`, `GlobalSearchResultGroup`

---

## 5. כללי דומיין מאושרים (`shared/domain/`)

| קובץ | אחריות עסקית |
| --- | --- |
| `permissions.ts` | מטריצת RBAC ל־4 תפקידים (`viewer`, `technician`, `manager`, `admin`) ו־8 פעולות (`view_portal`, `execute_inspection`, `report_corrective_action`, `approve_corrective_closure`, `return_from_maintenance`, `return_from_down`, `manage_users_and_base_data`, `verify_vendor_certificate`) |
| `inspectionRules.ts` | בדיקת השלמת ביקורת (`evaluateInspectionCompletion`): חסימת כל־NA, אכיפת סעיפי חובה/קריטיים ונימוק NA מהתבנית, הבחנה בין `passed` ל־`passed_with_issues` (`בוצעה עם ליקויים`), והרשאת החזרה לשירות (`canAuthorizeReturnToService`) |
| `equipmentCatalog.ts` | קיבוץ משפחות ומיקומים (`catalogSummary`), ספירת רשומות מול יחידות פיזיות, חיפוש ו־QR lookup מחמיר (`lookupCode`) ללא fallback שקט |
| `sourceAudit.ts` | ולידציית קריאה בלבד של נתוני מקור (`scripts/audit-equipment.ts`) לזיהוי כפילויות מזהים/QR וקישורים שבורים |

### מזהים קיימים והתנהגות חובה
- `passed_with_issues` מוצגת כ־**`בוצעה עם ליקויים`** לצד סטטוס חתימה **`חתום ומתויק`**.
- חתימה על ביקורת דורשת פעולה מפורשת ואינה מופקת אוטומטית משם הטכנאי.
- עריכת כל שדה רלוונטי לאחר חתימה מבטלת מיידית את מצב החתימה (ממומש באמצעות `form.subscribe` ב־`InspectionPreviewPage.tsx`).
- מעבר ציוד/תבנית/URL או שחזור טיוטה עם שינויים שלא נשמרו מפעיל חלון אישור מפורש.

---

## 6. ממצאי התאמת נתוני ציוד (לקריאה בלבד)

פירוט מלא נמצא ב־`docs/data/equipment-reconciliation.md`. ממצאים מחייבים לשימור:

- **מקור היסטורי שנבדק:** 25 רשומות ציוד, 18 מחלקות, 28 תזמונים — ללא שגיאות קישור.
- **23 רשומות** עם תזמון אחד לפחות; **5 מהן** כוללות שני תזמונים כל אחת — מודל עתידי **חייב לתמוך בריבוי תזמונים לציוד**.
- **`AC-DN-01` ו־`AC-DN-02`** אינם מתוזמנים.
- **הפער לגבי 13 פריטים לא מתוזמנים** (החלטה 6 בהיסטוריה) **נשאר פתוח** — אין להוסיף או להשלים תזמונים על סמך הנחות.
- **`sch-25` → `ELV-MAIN` → תבנית `hoists`** מחייב בדיקה מקצועית לפני שימוש תפעולי; אין להציג `hoists` כתבנית מעליות מאושרת.
- מבנה המקור אינו כולל שדות אחידים לסוג רשומה ולכמות פיזית — נדרש מיפוי מאושר לפני ייבוא.

---

## 7. תשתית Backend — שלב 3 (Milestone 1.6 — בתהליך, מקומית בלבד)

### מומש מקומית (טרם מחובר לייצור)
- **API & Routing:** Hono תחת `server/index.ts` ו־`server/routes/v1.ts` (`/api/v1/health`, `/api/v1/me`, `/api/v1/equipment`, `/api/v1/equipment/:id`, `/api/v1/locations`), עם `X-Request-Id`, מעטפת תגובה אחידה, טיפול שגיאות מרכזי וולידציית Zod (`shared/schemas/api.ts`).
- **Database & Migrations:** סכמת Drizzle SQLite/D1 (`server/db/schema.ts`: `units`, `roles`, `role_permissions`, `users`, `sessions`, `audit_logs`, `locations`, `equipment_categories`, `equipment`) ושתי מיגרציות מקומיות תחת `drizzle/`. תצורת פיתוח מקומית נפרדת ב־`wrangler.dev.jsonc` (`wrangler.jsonc` נשאר ללא שינוי).
- **ניהול מושבים (Session Management):** `D1SessionResolver.resolveAuthenticatedSession` (`server/auth/session.ts`) מעדכן `last_seen_at` ו־`idle_expires_at` במרווח מצומצם (`DEFAULT_SESSION_TOUCH_INTERVAL_MS = 5m`, חלון חוסר פעילות `DEFAULT_SESSION_IDLE_TIMEOUT_MS = 30m`) כדי למנוע כתיבה מיותרת בכל בקשה, חוסם חריגה מתפוגה מוחלטת (`expires_at`), מבצע עדכון מותנה אטומי ב־SQL, ואינו מחדש מושבים שפגו/בוטלו/לא תואמים ליחידה/שייכים לישות מושבתת. `csrf_token_hash` נשמר במשתנה הקשר פנימי בשרת בלבד ואינו נחשף ב־`/api/v1/me`.
- **הגנת CSRF קשורה למושב:** `csrfProtection()` (`server/auth/csrf.ts`) מורצת בתוך `v1Routes` מיד לאחר `requireAuth()`. מאמתת `Origin` (כולל דחיית `Origin: null`), דורשת התאמת `mechanix_csrf` ו־`x-csrf-token`, ומשווה את גיבובי SHA-256 מול `sessions.csrf_token_hash` בהשוואה קבועת־זמן (`timingSafeEqualHex`). כל חסימה מאומתת מתועדת ב־`audit_logs` ללא חשיפת אסימונים.
- **RBAC ובידוד יחידות:** `role_permissions` במסד הוא מקור האמת היחיד (ללא fallback סטטי ל־`shared/domain/permissions.ts`). deny-by-default לכל 4 התפקידים (`viewer`, `technician`, `manager`, `admin`). `enforceScopedUnitId` מתעד ניסיונות גישה חוצי־יחידות שנדחו ב־`audit_logs`.
- **עימוד וחיפוש:** `server/repositories/search.ts` מספק `likeContains` עם `ESCAPE '\'` להגנה על חיפוש תווים מילוליים (`%`, `_`, `\`) בציוד ובמיקומים; שאילתת הספירה בציוד מיישרת `INNER JOIN` מול רשימת השורות. `ApiMechanixService` (`src/services/apiRepository.ts`) מאחזר את כל עמודי `/equipment` ב־`getEquipmentList`, `searchGlobal` ו־`findEquipmentByQrCode` (ללא קטיעה ב־100 או ב־25 התאמות), מסיר כפילויות לפי `eqId`, משתמש ב־`lookupCode`, זורק שגיאה מפורשת בעימוד פגום/חסר, ואינו מבצע fallback שקט לדמו.
- **CI מקומי/PR:** `.github/workflows/ci.yml` מינימלי לקריאה בלבד (`permissions: contents: read`) עבור PR ל־`main`, ללא פריסה או סודות.

### מאומת בבדיקות אוטומטיות מקומיות
- `tests/unit/backendFoundation.test.ts` ו־`tests/unit/backendHardening.test.ts` (Vitest על SQLite בזיכרון עם שתי המיגרציות האמיתיות מ־`drizzle/` ואכיפת `PRAGMA foreign_keys = ON`): ריענון מושבים דטרמיניסטי דרך `clock.ts`, שמירת תפוגה מוחלטת, CSRF קשור למושב (חיובי + שלילי), מטריצת 4 תפקידים × 8 הרשאות מהמסד בלבד, בידוד יחידות ויומן דחיות, עימוד מעבר ל־100, חיפוש QR מעבר ל־25, וחיפוש תווים מילוליים (`%`, `_`, `\`).
- תרגול שחזור SQLite מקומי מבודד דרך `bun run check:recovery` (`node scripts/check-local-recovery.mjs`).

### ניתוח מפתח זר מורכב ב־`sessions` מול `users` (החלטה פתוחה)
בסכמה הנוכחית (`server/db/schema.ts`), הטבלה `sessions` מחזיקה שני מפתחות זרים נפרדים: `user_id → users.user_id` (`ON DELETE CASCADE`) ו־`unit_id → units.unit_id` (`ON DELETE RESTRICT`), לצד בדיקת זמן ריצה מחמירה `row.sessionUnitId !== row.unitId` ב־`D1SessionResolver`.

החלפה למפתח זר מורכב `(user_id, unit_id) → users(user_id, unit_id)` אינה מבוצעת כרגע משום ש:
- עם `ON UPDATE RESTRICT`/`NO ACTION` היא תחסום העברת משתמש מיחידה ליחידה כאשר קיימים מושבים היסטוריים/מבוטלים.
- עם `ON UPDATE CASCADE` היא תשכתב היסטוריית מושבים ועלולה להחיות מושב מיחידה קודמת ביחידה החדשה אם לא בוטל.

**מצב:** הסכמה הקיימת נשמרת; נדרשת הכרעת בעל המוצר (האם לאכוף ביטול אטומי של מושבים בעת העברת משתמש בלוגיקת השירות בלבד, או לתכנן מודל אחר).

### תרגול שחזור מקומי
הריצו `bun run check:recovery` (או `node scripts/check-local-recovery.mjs`) עם Node לפי `.node-version`. התרגול יוצר מסד SQLite סינתטי בזיכרון, מגבה אחרי כל מיגרציה ומשחזר לקובץ זמני נפרד. הוא משווה סכמה ותוכן, בודק שלמות וקשרים, ומשווה שדרוג מעותק משוחזר לשדרוג המקור. הקבצים הזמניים נמחקים בסיום.

התרגול אינו מתחבר ל־Cloudflare ואינו בודק שחזור D1 מרוחק, קבצי R2 או התחברות משתמשים.

### ממתין לתשתית מרוחקת ולהחלטות בעל מוצר (שלב 3 טרם הושלם)
- **תשתית מרוחקת:** הקמת סביבת בדיקות/D1/R2 מאושרות, הרצת מיגרציות מרוחקות, תרגול גיבוי ושחזור מבודד עם מדידת זמן ובדיקת הרשאות בסביבה מרוחקת, וחיבור API לייצור.
- **החלטות בעל מוצר:** בחירת ספק זהות (SSO/OIDC או מקומי) ומימוש `login`/`logout`, הכרעה בנושא העברת משתמש בין יחידות ו־`sessions`, אימות `wrangler.jsonc` (`"name": "electrocore"`), וסגירת פער נתוני המקור (החלטה 6 / `ELV-MAIN`).
- **שלבים מתקדמים:** ייבוא נתוני מקור מותאמים (שלב 4) ומצב offline מבוקר לקריאה בלבד (שלב 6).
