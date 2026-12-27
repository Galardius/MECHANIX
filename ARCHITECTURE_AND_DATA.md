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

## 7. תשתית Backend ושילוב Frontend — שלב 3 (Milestone 1.9 — בתהליך)

> **הבהרה:** **Clerk** נבחר כספק הזהות המנוהל הראשון (תחילה ב־Development instance חינמי) עם שמירה על אי־תלות בספק ותאימות עתידית ל־SSO/OIDC ארגוני. צד השרת נבדק מול JWT קריפטוגרפיים סינתטיים (RS256) דרך `@clerk/backend` ו־`@clerk/hono`, וצד הלקוח חובר באופן מותנה דרך `@clerk/react@6.22.4` עם שכבת `AuthProvider` בלתי־תלויה בספק; **אימות חי מקצה לקצה מול instance של Clerk טרם הושלם**. מצב הדגמה (`demo`) נשאר ברירת המחדל.

### מומש מקומית (טרם מחובר לייצור)
- **שילוב Frontend ואימות מותנה (Milestone 1.9):**
  - `src/app/providers/AuthProvider.tsx`: חוזה `useAppAuth()` בלתי־תלוי בספק; טוען `<ClerkProvider>` אך ורק במצב `VITE_AUTH_MODE=clerk` עם מפתח `pk_*` תקין, ונכשל סגור (`misconfigured`) ללא חזרה לדמו.
  - `src/services/authClient.ts` + `src/services/apiClient.ts`: שימוש חוזר ב־`GET /api/v1/me`, `POST /api/v1/auth/clerk/exchange` ו־`POST /api/v1/auth/clerk/logout`; `sanitizeReturnTo` למניעת open redirects ולולאות `/login`; סיווג שגיאות עברי לא־מזהה.
  - `src/components/auth/AuthGuard.tsx`: חוסם רינדור תוכן מוגן במצב `clerk` עד לאימות מושב MECHANIX תקף, משמר `returnTo`, מונע כפילות `exchange`, מסנכרן `logout`/`revoked` בין לשוניות דרך `BroadcastChannel('mechanix_auth_events_v1')` (ללא אסימונים או PII), ומנקה את מטמון `QueryClient` ביציאה/שינוי זהות תוך שימור `mechanix_2_ui_prefs_v1` ו־`mechanix_2_demo_inspection_drafts_v1`.
  - `src/features/auth/LoginFormView.tsx`, `src/features/auth/ClerkLoginFlow.tsx`, `src/features/auth/LoginPage.tsx`: מסך הכניסה העברי הרשמי (`כניסה למערכת`), ללא הרשמה ציבורית / כניסה חברתית / מספרי גרסה; כולל אימות MFA / `client_trust` ואיפוס סיסמה (`resetPasswordEmailCode`).
  - `vite.config.ts` (`proxy` עבור `/api` אל `http://127.0.0.1:8787` עם `changeOrigin: false` לשימור `Origin` עבור CSRF/`azp`) ו־`scripts/map-local-identity.mjs` (`bun run db:map-identity`) למיפוי זהות סינתטית מפורש ואידמפוטנטי במסד SQLite מקומי בלבד.
- **API & Routing:** Hono תחת `server/index.ts` ו־`server/routes/v1.ts` (`/api/v1/health`, `/api/v1/me`, `/api/v1/equipment`, `/api/v1/equipment/:id`, `/api/v1/locations`), וכן `/api/v1/auth/clerk/exchange` ו־`/api/v1/auth/clerk/logout` (מוחזרות `404` במצב `demo` ו־`503` בתצורת `clerk` חסרה/לא תקינה).
- **Database & Migrations:** סכמת Drizzle SQLite/D1 (`server/db/schema.ts`: `units`, `roles`, `role_permissions`, `users`, `user_identities`, `sessions`, `audit_logs`, `locations`, `equipment_categories`, `equipment`) ושלוש מיגרציות מקומיות תחת `drizzle/`. מיגרציה `0002_yummy_rocket_racer.sql` היא תוספתית ותואמת לאחור בלבד (המיגרציות `0000` ו־`0001` לא שונו). תצורת הייצור `wrangler.jsonc` נשארה ללא שינוי.
- **מיפוי זהויות תלוי־ספק (`user_identities`):**
  - מפריד ספק (`provider_id`), מנפיק מנורמל (`issuer`) ומזהה נושא (`subject`), עם אילוצי ייחודיות `(issuer, subject)` ו־`(provider_id, issuer, subject)` למניעת התנגשויות בין ספקים/מופעים.
  - תומך בריבוי ספקים למשתמש פנימי יחיד תוך שימור `user_id`, הרשאות, יחידות ויומן ביקורת.
  - **ללא קישור אוטומטי לפי אימייל** — נדרש מיפוי מפורש ע״י `admin` (`AuthService.mapUserIdentity`). העמודה ההיסטורית `users.identity_subject` נשמרת רק לתאימות לאחור ואינה משמשת לאימות חדש.
- **מתאם Clerk (`server/auth/clerkIdentityProvider.ts`, `server/middleware/clerkAuth.ts`):**
  - מבוסס SDK רשמיים: `@clerk/backend` (`verifyToken`, `verifyWebhook`) ו־`@clerk/hono` (`clerkMiddleware`, `getAuth`).
  - מאמת חתימה, אלגוריתם, `iss`, `azp` (חובה), `exp`, `nbf`, `iat`, `sub`, `sid`, דוחה `sts === 'pending'` ודוחה אסימוני התחזות (`act`).
  - מתעלם מתביעות `role`/`permissions`/`unitId`/`org_role`/`public_metadata`/`email` ב־JWT; הרשאות נפתרות אך ורק מהמסד.
  - מפריד בין זהות לא תקינה (`401`) לבין אי־זמינות ספק/JWKS/תצורה (`503`), ללא חשיפת סודות או אסימונים גולמיים.
- **סנכרון מושבים ומניעת שחזור שקט (`sessions`):**
  - נוספו עמודות nullable ב־`sessions`: `identity_provider_id`, `identity_issuer`, `provider_session_hash` (גיבוב SHA-256 של `${issuer}\0${sid}`), ו־`revocation_reason`.
  - לאחר יציאה (`logout`), ביטול מקומי/מנהלי, שינוי תפקיד, העברת יחידה, השבתת משתמש או ביטול מצד הספק (`syncProviderSessionRevoked`/`syncProviderUserDisabled`) — אותו `sid` של Clerk **אינו יכול** ליצור מחדש מושב ב־MECHANIX; נדרשת התחברות חדשה אצל הספק.
  - רוטציית מושב (`revocation_reason = 'rotated'`) ממשיכה לפעול כסדרה.
- **תצורה ומדיניות (`server/auth/config.ts`, `server/auth/authPolicy.ts`, `src/services/authConfig.ts`, `.env.example`):**
  - כישלון סגור (fail-closed) במצב `clerk` כאשר חסר/פגום מפתח, `issuer` (`https://`) או `CLERK_AUTHORIZED_PARTIES`.
  - מדיניות מאושרת: `invite_only`, ללא הרשמה ציבורית, `email_password` בלבד, ללא social logins, ללא גישה תפעולית אנונימית, מיפוי מפורש ע״י מנהל, והיערכות עתידית ל־MFA למשתמשים פריווילגיים (`admin`, `manager` — דורש תוכנית בתשלום ב־Production).
  - מדריך הגדרה מלא לבעל המוצר תחת `docs/auth/clerk-setup.md`.
- **הגנת CSRF, ריענון אטומי, RBAC ויומן ביקורת:** נשמרו במלואם מ־Milestone 1.6/1.7; בדיקת ההשחרה (redaction) ב־`auditRepository.ts` הורחבה גם ל־`sk_test_`/`sk_live_`/`whsec_`, מחרוזות JWT ומפתחות Clerk.
- **CI מקומי/PR:** `.github/workflows/ci.yml` לקריאה בלבד (`permissions: contents: read`) עבור PR ל־`main`, ללא פריסה או סודות.

### מאומת בבדיקות אוטומטיות מקומיות
- `tests/unit/backendFoundation.test.ts`, `tests/unit/backendHardening.test.ts`, `tests/unit/authFoundation.test.ts`, `tests/unit/clerkIntegration.test.ts`, `tests/unit/frontendAuth.test.ts`, `tests/components/authFlow.test.tsx` ו־`tests/e2e/loginVisualAndA11y.spec.ts`.
- תרגול שחזור SQLite מקומי מבודד דרך `bun run check:recovery` (`node scripts/check-local-recovery.mjs`, מאמת כעת את `0000`, `0001` ו־`0002`).

### ניתוח מפתח זר מורכב ב־`sessions` מול `users` (החלטה פתוחה)
בסכמה הנוכחית (`server/db/schema.ts`), הטבלה `sessions` מחזיקה שני מפתחות זרים נפרדים: `user_id → users.user_id` (`ON DELETE CASCADE`) ו־`unit_id → units.unit_id` (`ON DELETE RESTRICT`), לצד בדיקת זמן ריצה מחמירה ואימות אטומי ב־`D1SessionResolver`. בהעברת משתמש (`reassignUserUnit`), כל המושבים הפעילים מבוטלים אטומית ב־`db.batch` בעוד שורות `sessions.unit_id` ההיסטוריות נשמרות שלמות.

**מצב:** הסכמה הקיימת נשמרת; נדרש אישור בעל המוצר שמדיניות ביטול־אטומי־בשירות היא הפתרון הקבוע.

### תרגול שחזור מקומי
הריצו `bun run check:recovery` עם Node לפי `.node-version`. התרגול יוצר מסד SQLite סינתטי בזיכרון, מגבה אחרי כל מיגרציה (`0000`, `0001`, `0002`) ומשחזר לקובץ זמני נפרד, כולל אימות אילוצי הייחודיות והמפתחות הזרים ב־`user_identities`. התרגול אינו מתחבר ל־Cloudflare ואינו בודק שחזור D1 מרוחק או R2.

### דרישות להמשך שלב 3 (ממתין לבעל המוצר ולתשתית מרוחקת)
- **הקשחת Clerk Development instance ואימות חי:** מעבר `sign_up_mode` מ־`public` ל־`invite_only` ב־Clerk Dashboard, הכנסת משתני `.env.local` ו־`.dev.vars`, וביצוע אימות חי מקצה לקצה מול משתמש סינתטי ממופה.
- **Webhooks & Rate Limiting:** חשיפת נתיב webhook מאומת Svix (`verifyWebhook`) והגבלת קצב לפני חיבור API לייצור.
- **תשתית staging/production:** הקמת סביבת בדיקות/D1/R2 מאושרות, סודות מנוהלים מחוץ למאגר, מיגרציות מרוחקות, תרגול גיבוי ושחזור מבודד עם מדידת זמן ובדיקת הרשאות לאחר שחזור.
- **החלטות בעל מוצר:** אישור מדיניות ביטול מושבים בהעברת יחידה, משך תפוגת מושב מוחלטת/חוסר פעילות לייצור, החלטה עסקית על MFA בתשלום ב־Production, אימות `wrangler.jsonc` (`"name": "electrocore"`), סגירת פער נתוני המקור (החלטה 6 / `ELV-MAIN`), ואישור חזותי של מסכים מלאים (`visual-review/approved/`).
- **שלבים מתקדמים:** ייבוא נתוני מקור מותאמים (שלב 4) ומצב offline מבוקר לקריאה בלבד (שלב 6).
