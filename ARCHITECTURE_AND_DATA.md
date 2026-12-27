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

## 7. תשתית Backend — שלב 3 (Milestone 1.5.1, מקומית בלבד)

### מומש מקומית (טרם מחובר לייצור)
- **API & Routing:** Hono תחת `server/index.ts` ו־`server/routes/v1.ts` (`/api/v1/health`, `/api/v1/me`, `/api/v1/equipment`, `/api/v1/equipment/:id`, `/api/v1/locations`), עם `X-Request-Id`, מעטפת תגובה אחידה, טיפול שגיאות מרכזי וולידציית Zod (`shared/schemas/api.ts`).
- **Database & Migrations:** סכמת Drizzle SQLite/D1 ראשונית (`server/db/schema.ts`: `units`, `roles`, `role_permissions`, `users`, `sessions`, `audit_logs`, `locations`, `equipment_categories`, `equipment`) ושתי מיגרציות מקומיות תחת `drizzle/`. תצורת פיתוח מקומית נפרדת ב־`wrangler.dev.jsonc` (`wrangler.jsonc` נשאר ללא שינוי).
- **Auth, RBAC, Unit Isolation & CSRF:** Deny-by-default ב־`server/middleware/auth.ts`, `D1SessionResolver` עם גיבוב SHA-256 ל־tokens (`server/auth/session.ts`), ממשק `IdentityProvider` להרחבה עתידית, הגנת CSRF (`server/auth/csrf.ts`), ויומן ביקורת מצרף־בלבד (`server/repositories/auditRepository.ts`) שמסתיר שדות רגישים.
- **הכנת Frontend:** `MechanixApiClient`, `ApiMechanixService` ו־`createMechanixDataService` (`src/services/providerFactory.ts`). ברירת המחדל נשארת `demo`; מצב `api` מעביר שגיאות ללא fallback שקט לדמו.

### תרגול שחזור מקומי
הריצו `node scripts/check-local-recovery.mjs` עם Node לפי `.node-version`. התרגול יוצר מסד SQLite סינתטי בזיכרון, מגבה אחרי כל מיגרציה ומשחזר לקובץ זמני נפרד. הוא משווה סכמה ותוכן, בודק שלמות וקשרים, ומשווה שדרוג מעותק משוחזר לשדרוג המקור. שינוי הרשאות בעותק בודק שההשוואה מזהה פער ושהמקור והגיבוי נשארים ללא שינוי. הקבצים הזמניים נמחקים בסיום.

התרגול אינו מתחבר ל־Cloudflare. הוא אינו בודק שחזור D1 מרוחק, קבצי R2 או התחברות משתמשים. לפני מעבר לשלב 4 יש לבדוק גישה לכל תפקיד, בידוד יחידות ותפוגת מושבים בסביבת בדיקות, ולתרגל בה שחזור מבודד עם מדידת זמן ובדיקת הרשאות.

### טרם מומש / טרם חובר
- **שלב 3:** בחירת ספק זהות סופי, נקודות כניסה/יציאה (`login`/`logout`), הקמת סביבת בדיקות/D1/R2 מאושרות, מיגרציות מרוחקות, תרגול גיבוי ושחזור בסביבה מרוחקת וחיבור API לייצור.
- **שלבים מתקדמים:** ייבוא נתוני מקור מותאמים (שלב 4) ומצב offline מבוקר לקריאה בלבד (שלב 6).
