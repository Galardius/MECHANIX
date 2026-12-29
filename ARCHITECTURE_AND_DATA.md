# ARCHITECTURE_AND_DATA.md — ארכיטקטורה, גבולות מודולים ומודל נתונים

שלב 3 בתהליך (Milestone 1.9.1) לצד איחוד פונקציונליות MVP Batches 1–3 (Batch 4). הממשק פועל במצב הדגמה מבודד דרך שכבת שירות ניתנת להחלפה (`MechanixDataService`), ותשתית השרת והאימות המקומית (`server/`, `drizzle/`, `@clerk/react`) שמורה במלואה.

---

## 1. ארכיטקטורה מודולרית נוכחית (Modular Monolith — Frontend)

```text
src/routes/router.tsx        (TanStack Router — Dashboard eager, 14 secondary routes lazy, AuthGuard)
        │
        ▼
src/layouts/AppShell.tsx     (מעטפת RTL, סרגל צד, כותרת, חיפוש גלובלי, ניווט תחתון, סורק QR במצלמה)
        │
        ▼
src/features/*               (auth, dashboard, equipment, maintenance, inspections, tasks,
        │                     knowledge, documents, contacts, reports, notifications,
        │                     settings [כולל Import, Backup & Profile], ו-dev במצב פיתוח בלבד)
        ▼
src/components/*             (ui/, auth/, common/, feedback/, forms/, navigation/, tables/)
src/hooks/*                  (useDemoData, useMediaQuery)
src/lib/*                    (qrCamera — WebRTC camera stream, jsQR decoder, qrcode generator)
        │
        ▼
src/services/*               (חוזה MechanixDataService + יישום הדגמה demoRepository
        │                     + לקוח apiRepository + apiClient + authClient + authConfig
        │                     + DocumentStorageAdapter [R2-ready]
        │                     + demoInspectionDraftRepository מבודד)
        │                     *** 0 ייבואים ישירים של demoOperationalStore מתוך UI ***
        ▼
shared/*                     (דומיין טהור ללא תלות ב-React/DOM/Vite:
                              clock, permissions, inspectionRules, equipmentCatalog,
                              maintenanceSchedule, vendorCertificates, qrPayload,
                              reports, spreadsheetExport, dataImport, demoBackup,
                              sourceAudit, constants, schemas, types)
```

### גבולות אחריות (Feature Boundaries)
- **`src/app/providers/`**: `AppProviders` (QueryClient, TooltipProvider, Toaster, DirectionProvider, AuthProvider) ו־`ThemeProvider` (העדפות מראה לפי משתמש). `AuthProvider` טוען `<ClerkProvider>` באופן מותנה רק ב־`VITE_AUTH_MODE=clerk`.
- **`src/components/auth/`**: `AuthGuard` — חוסם רינדור נתיבים מוגנים (כולל `/documents`, `/maintenance`, `/tasks`, `/knowledge`, `/contacts`, `/reports`) במצב `clerk` עד לאימות מושב MECHANIX תקף.
- **`src/components/ui/`**: רכיבי shadcn/ui מקומיים מעל Radix primitives — ללא לוגיקה עסקית או הרשאות.
- **`src/components/common|forms|tables|navigation|feedback/`**: מבני פריסה ו־UX משותפים (`PageContainer`, `PageHeader`, `PageToolbar`, `PageSection`, `ActionBar`, `DialogLayout`, `FormLayout`, `DataTable`, `GlobalSearch`, `QrScannerDialog`, `LoadingState`, `EmptyState`, `ErrorState`, `StatusIndicators`).
- **`src/features/`**: כל מודול אחראי למסכים ולזרימות שלו בלבד. כל הקריאות והמוטציות התפעוליות עוברות אך ורק דרך `mechanixService` (`MechanixDataService`) ו־`useDemoData` hooks — אפס גישה ישירה ל־`demoOperationalStore` מתוך `src/features/`, `src/components/` או `src/layouts/` (נאכף אוטומטית ב־`tests/unit/batch3Delivery.test.ts`).
- **`src/features/dev/DesignSystemPreviewPage.tsx`**: נטען אך ורק תחת `import.meta.env.DEV` ומוסר לחלוטין מ־`dist/` בבניית ייצור (`NODE_ENV=production bun run build`).
- **`src/services/documentStorage.ts`**: ממשק אחסון עצמאי (`DocumentStorageAdapter`) המפריד לחלוטין בין מטא־דאטה של מסמכים לבין אחסון בינארי. במצב הדגמה פעיל `DemoDocumentStorageAdapter` המייצר מפתחות אובייקט לפי מוסכמת `units/{unitId}/documents/{docId}/{fileName}` אך **דוחה במפורש** העלאה/הורדה בינארית ואינו שומר בינאריים ב־`localStorage`.
- **`shared/`**: קוד טהור המתאים לשימוש חוזר ישיר בשרת (`Cloudflare Workers`). אינו תלוי ב־`import.meta.env` או ב־DOM.

---

## 2. שעון מערכת מרכזי (`shared/domain/clock.ts`)

- אזור זמן קבוע: **`Asia/Jerusalem`** (`APP_TIMEZONE`).
- תומך בהזרקת שעון דטרמיניסטי (`setClockProvider`) לבדיקות יחידה/רכיבים.
- פונקציות עיקריות: `getNow`, `getTodayIso`, `getCurrentYear`, `isValidIsoDate`, `diffDaysIso`, `addCalendarMonthsIso`, `addCalendarDaysIso`, `formatDisplayDate`, `getRelativeDueLabel`.
- כל חישוב תאריכים קלנדרי (תזמונים, דוחות, תפוגת אישורים, טיוטות, חתימות וגיבויים) עובר אך ורק דרך `clock.ts`.

---

## 3. בידוד אחסון מקומי (`localStorage`)

| מפתח | בעלות | תוכן | הערה |
| --- | --- | --- | --- |
| `mechanix_2_ui_prefs_v1` | `ThemeProvider` + `index.html` | `currentUserId`, `theme`, `byUser[id]` (`mode`, `palette`, `density`, `textSize`, `sidebarCollapsed`, `reducedMotion`) | מסונכרן בין לשוניות (`storage` event); לעולם אינו מכיל נתונים עסקיים |
| `mechanix_2_demo_inspection_drafts_v1` | `demoInspectionDraftRepository` | מפת טיוטות לפי `userId::templateId::eqId` (`items`, `generalNotes`, `inspectionDate`, `technicianName`, `savedAtIso`) | **אינו שומר חתימה**; שחזור טיוטה תמיד מתחיל לא חתום |
| `mechanix_2_demo_ops_v1` | `demoOperationalStore` (נגיש רק דרך `demoRepository`) | מאגר הדגמה תפעולי מבודד ומתמשך (תואם־לאחור ל־Batch 1 ו־Batch 2): ציוד, מיקומים מנוהלים, קטגוריות, תזמוני תחזוקה מרובים, תבניות ביקורת מנוהלות מהדורות, ביקורות חתומות כצילומי מצב היסטוריים, פעולות מתקנות והיסטוריית טיפול, יומן החזרה לשירות, התראות, מאגר ידע, מסמכים טכניים (מטא־דאטה בלבד), אנשי קשר/ספקים, אישורי ספקים והעדפות התראה | **אין שמירת קבצים בינאריים** ואין שמירת אישורים/טוקנים/סודות; מבודד מ־UI prefs ומובחן במפורש ממסד ייצור |

---

## 4. נתוני הדגמה (Demo Fixtures) וקשרי ישויות

- **מימוש נוכחי:** `src/services/demoFixtures.ts` מספק נתונים סינתטיים ומבודדים בלבד. אין נתוני ייצור או פרטים אישיים/רפואיים.
- **קטלוג ההדגמה:** מציג **11 רשומות** המייצגות **16 יחידות פיזיות** (למשל `DEMO-GRP-01` מייצג קבוצה של 6 שוטפי סירים). הדוח הניהולי "כמויות פיזיות מול רשומות במסד הנתונים" ויתר הדוחות שומרים על הבחנה מדויקת בין מספר רשומות למספר יחידות פיזיות.
- **פרמטרי URL:** בקטלוג הציוד (`tab`, `q`, `category`, `family`, `location`, `status`) ובמסמכים/מאגר ידע (`eqId`, `docId`) — נשמרים לקישור ישיר וניווט Back/Forward.

### ישויות עיקריות (`shared/types/domain.ts`)
- `DemoUser` (`userId`, `username`, `fullName`, `role`, `unit`, `email`, `phone`, `isDemoAccount`)
- `EquipmentRecord` (`eqId`, `name`, `family`, `category`, `status`, `location`, `serialNumber?`, `assetNumber?`, `qrCode?`, `quantity`, `recordKind`, `isUnscheduled`, `scheduleSummary?`)
- `ManagedLocationRecord`, `ManagedCategoryRecord`, `MaintenanceScheduleRecord`
- `InspectionTemplate` (`templateId`, `model`, `equipmentFamily?`, `version?`, `isArchived?`, `items[]` עם `section?`, `isMandatory`, `isCritical`, `requireNaJustification`) ו־`SignedInspectionLogEntry` (צילום מצב בלתי ניתן לשינוי)
- `OperationalTask`, `CorrectiveActionRecord` (כולל `resolutionNotes`, `history[]`), `ReturnToServiceRecord`
- `OperationalAlert`, `NotificationPreferences` (`overdueMaintenanceAlerts`, `inspectionDeficiencyAlerts`, `certificateExpiryAlerts`, `returnToServiceNotifications`)
- `TechnicalDocumentRecord` (`docId`, `title`, `category`, `referenceCode?`, `version`, `documentDateIso`, `description?`, `linkedEquipmentIds?`, `linkedContactId?`, `supplierName?`, `externalUrl?`, `storageProvider: 'none' | 'r2_pending' | 'r2'`, `storageObjectKey?`, `fileName?`, `isArchived`, `archivedAtIso?`)
- `UpcomingInspectionPreview`, `ContactPreview`, `VendorCertificateRecord`, `KnowledgeEntry` (כולל `parts`), `GlobalSearchResultGroup`

---

## 5. כללי דומיין מאושרים (`shared/domain/`)

| קובץ | אחריות עסקית |
| --- | --- |
| `permissions.ts` | מטריצת RBAC ל־4 תפקידים (`viewer`, `technician`, `manager`, `admin`) ו־8 פעולות מאושרות |
| `inspectionRules.ts` | בדיקת השלמת ביקורת (`evaluateInspectionCompletion`): חסימת כל־NA, אכיפת סעיפי חובה/קריטיים ונימוק NA, הבחנה בין `passed` ל־`passed_with_issues` (`בוצעה עם ליקויים`), והרשאת החזרה לשירות (`canAuthorizeReturnToService`) |
| `equipmentCatalog.ts` | קיבוץ משפחות ומיקומים (`catalogSummary`), ספירת רשומות מול יחידות פיזיות, וחיפוש QR מחמיר (`lookupCode`) לפי `eqId` / `qrCode` / `assetNumber` / `serialNumber` ללא fallback שקט |
| `qrPayload.ts` | בניית מזהה QR יציב ללא נתונים רגישים (`buildStableEquipmentQrPayload`), סינון מזהים מסוכנים או PII (`isSafeQrIdentifier`), וחילוץ קוד נקי מסריקת מצלמה (`extractEquipmentCodeFromScan`) |
| `maintenanceSchedule.ts` | חישוב מופעי תחזוקה קלנדריים אמיתיים (`fixed_calendar` כברירת מחדל, `floating` פרטנית) ללא קפיצות 30 יום |
| `vendorCertificates.ts` | הערכת תוקף אישורי ספקים (45 ימים ברירת מחדל, טווח `1–365`) ואימות מפורש ע״י מנהל בלבד |
| `reports.ts` | חישוב דטרמיניסטי של 11 דוחות ניהוליים מנתונים חיים בלבד (ללא פברוק נתונים או אחוזי השלמה) |
| `spreadsheetExport.ts` | הגנה מהזרקת נוסחאות בגיליונות (`sanitizeSpreadsheetText`, CWE-1236), יצירת CSV עברי עם UTF-8 BOM, ומחולל OOXML `.xlsx` מרובה־גיליונות RTL טהור |
| `dataImport.ts` | ניתוח CSV עברי, יצירת 6 תבניות ייבוא, מיפוי עמודות אוטומטי/ידני, ולידציה לפי שורה, זיהוי כפילויות וקשרים חסרים — ללא דריסה שקטה וללא תזמון אוטומטי |
| `demoBackup.ts` | מעטפת גיבוי JSON מנוהלת גרסה להדגמה בלבד, סינון סודות/טוקנים (`stripSensitiveFields`), checksum שלמות, ולידציה, תצוגת ספירות ותאימות לאחור ל־Batch 1 ו־Batch 2 |
| `sourceAudit.ts` | ולידציית קריאה בלבד של נתוני מקור (`scripts/audit-equipment.ts`) |

### מזהים קיימים והתנהגות חובה
- `passed_with_issues` מוצגת כ־**`בוצעה עם ליקויים`** לצד סטטוס חתימה **`חתום ומתויק`**.
- חתימה על ביקורת דורשת פעולה מפורשת ואינה מופקת אוטומטית משם הטכנאי.
- עריכת כל שדה רלוונטי לאחר חתימה מבטלת מיידית את מצב החתימה (ממומש באמצעות `form.subscribe` ב־`InspectionPreviewPage.tsx`).
- מעבר ציוד/תבנית/URL או שחזור טיוטה עם שינויים שלא נשמרו מפעיל חלון אישור מפורש.

---

## 6. ממצאי התאמת נתוני ציוד (לקריאה בלבד)

פירוט מלא נמצא ב־`docs/data/equipment-reconciliation.md`. כללים מחייבים שנשמרו במלואם גם ב־Batch 3 (כולל בייבוא מבוקר ובדוחות):

- **מקור היסטורי שנבדק:** 25 רשומות ציוד, 18 מחלקות, 28 תזמונים — ללא שגיאות קישור.
- **23 רשומות** עם תזמון אחד לפחות; **5 מהן** כוללות שני תזמונים כל אחת — מודל הנתונים תומך בריבוי תזמונים לציוד יחיד בלוח התחזוקה, בכרטיס הציוד ובדוחות.
- **`AC-DN-01` ו־`AC-DN-02`** אינם מתוזמנים; ייבוא ציוד חדש לעולם אינו יוצר תזמון אוטומטית.
- **הפער לגבי 13 פריטים לא מתוזמנים** (החלטה 6) נשאר פתוח עד להחלטת בעל המוצר.
- **`sch-25` → `ELV-MAIN` → תבנית `hoists`** מחייב בדיקה מקצועית לפני שימוש תפעולי; אין להציג `hoists` כתבנית מעליות מאושרת.
- מבנה המקור אינו כולל שדות אחידים לסוג רשומה ולכמות פיזית — נדרש מיפוי מאושר לפני ייבוא.

---

## 7. תשתית Backend ושילוב Frontend — שלב 3 (Milestone 1.9 / 1.9.1 — בתהליך)

> **הבהרה:** **Clerk** נבחר כספק הזהות המנוהל הראשון (תחילה ב־Development instance חינמי) עם שמירה על אי־תלות בספק ותאימות עתידית ל־SSO/OIDC ארגוני. צד השרת נבדק מול JWT קריפטוגרפיים סינתטיים (RS256) דרך `@clerk/backend` ו־`@clerk/hono`, וצד הלקוח חובר באופן מותנה דרך `@clerk/react@6.22.4` עם שכבת `AuthProvider` בלתי־תלויה בספק; **אימות חי מקצה לקצה מול instance של Clerk טרם הושלם**. מצב הדגמה (`demo`) נשאר ברירת המחדל.

### מומש מקומית (טרם מחובר לייצור)
- **שילוב Frontend ואימות מותנה (Milestone 1.9 / 1.9.1):**
  - `src/app/providers/AuthProvider.tsx`: חוזה `useAppAuth()` בלתי־תלוי בספק; טוען `<ClerkProvider>` אך ורק במצב `VITE_AUTH_MODE=clerk` עם מפתח `pk_*` תקין, ונכשל סגור (`misconfigured`) ללא חזרה לדמו.
  - `src/services/authClient.ts` + `src/services/apiClient.ts`: שימוש חוזר ב־`GET /api/v1/me`, `POST /api/v1/auth/clerk/exchange` ו־`POST /api/v1/auth/clerk/logout`; `sanitizeReturnTo` למניעת open redirects ולולאות `/login`; סיווג שגיאות עברי לא־מזהה.
  - `src/components/auth/AuthGuard.tsx`: חוסם רינדור תוכן מוגן (כולל `/documents`) במצב `clerk` עד לאימות מושב MECHANIX תקף, משמר `returnTo`, מונע כפילות `exchange`, מסנכרן `logout`/`revoked` בין לשוניות דרך `BroadcastChannel('mechanix_auth_events_v1')` (ללא אסימונים או PII), ומנקה את מטמון `QueryClient` ביציאה/שינוי זהות תוך שימור `mechanix_2_ui_prefs_v1` ו־`mechanix_2_demo_inspection_drafts_v1`.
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
- `tests/unit/backendFoundation.test.ts`, `tests/unit/backendHardening.test.ts`, `tests/unit/authFoundation.test.ts`, `tests/unit/clerkIntegration.test.ts`, `tests/unit/frontendAuth.test.ts`, `tests/unit/batch5aCoreBackend.test.ts`, `tests/components/authFlow.test.tsx` ו־`tests/e2e/loginVisualAndA11y.spec.ts`.
- תרגול שחזור SQLite מקומי מבודד דרך `bun run check:recovery` (`node scripts/check-local-recovery.mjs`, מאמת כעת את `0000`, `0001`, `0002` ו־`0003`).

### ניתוח מפתח זר מורכב ב־`sessions` מול `users` (מאושר)
בסכמה הנוכחית (`server/db/schema.ts`), הטבלה `sessions` מחזיקה שני מפתחות זרים נפרדים: `user_id → users.user_id` (`ON DELETE CASCADE`) ו־`unit_id → units.unit_id` (`ON DELETE RESTRICT`), לצד בדיקת זמן ריצה מחמירה ואימות אטומי ב־`D1SessionResolver`. בהעברת משתמש (`reassignUserUnit`), כל המושבים הפעילים מבוטלים אטומית ב־`db.batch` בעוד שורות `sessions.unit_id` ההיסטוריות נשמרות שלמות.

**מצב:** הסכמה הקיימת נשמרת ללא שינוי (מדיניות ביטול אטומי ב־`db.batch` מאושרת).

### תרגול שחזור מקומי
הריצו `bun run check:recovery` עם Node לפי `.node-version`. התרגול יוצר מסד SQLite סינתטי בזיכרון, מגבה אחרי כל מיגרציה (`0000`, `0001`, `0002`, `0003`) ומשחזר לקובץ זמני נפרד, כולל אימות אילוצי הייחודיות והמפתחות הזרים ב־`user_identities`, `equipment` ו־8 טבלאות ליבת הפיילוט (כולל `CASCADE` על `corrective_action_history` ו־`alert_reads`). התרגול אינו מתחבר ל־Cloudflare ואינו בודק שחזור D1 מרוחק או R2.

### דרישות להמשך שלב 3 (ממתין לבעל המוצר ולתשתית מרוחקת)
- **הקשחת Clerk Development instance ואימות חי:** מעבר `sign_up_mode` מ־`public` ל־`invite_only` ב־Clerk Dashboard, הכנסת משתני `.env.local` ו־`.dev.vars`, וביצוע אימות חי מקצה לקצה מול משתמש סינתטי ממופה.
- **Webhooks & Rate Limiting:** חשיפת נתיב webhook מאומת Svix (`verifyWebhook`) והגבלת קצב לפני חיבור API לייצור.
- **תשתית staging/production:** הקמת סביבת בדיקות/D1/R2 מאושרות, סודות מנוהלים מחוץ למאגר, מיגרציות מרוחקות, תרגול גיבוי ושחזור מבודד עם מדידת זמן ובדיקת הרשאות לאחר שחזור.
- **החלטות בעל מוצר:** משך תפוגת מושב מוחלטת/חוסר פעילות לייצור, החלטה עסקית על MFA בתשלום ב־Production, אימות `wrangler.jsonc` (`"name": "electrocore"`), סגירת פער נתוני המקור (החלטה 6 / `ELV-MAIN`), ואישור חזותי של מסכים מלאים (`visual-review/approved/`).
- **שלבים מתקדמים:** השלמת מודולי Batch 5B (ספר תקלות, ספקים/אישורים, מסמכים/R2, הגדרות התראה וייבוא CSV בצד השרת), ייבוא נתוני מקור מותאמים (שלב 4) ומצב offline מבוקר לקריאה בלבד (שלב 6).

---

## 8. מימוש Backend לליבת הפיילוט (Batch 5A — מומש מקומית) ומפרט Batch 5B

סעיף זה מסכם את תשתית **Batch 5A** שמומשה מקומית (מיגרציה `0003` + נתיבי `/api/v1/*` + חיבור `ApiMechanixService` ו־`providerFactory`) ומסמן את המודולים המשלימים שנדחו ל־**Batch 5B**.

### 8.1 ניתוק שכבת ה־UI ממחסן ההדגמה (`providerFactory.ts`)
- כל ה־hooks ורכיבי ה־UI (`src/hooks/useDemoData.ts`, `QrScannerDialog.tsx` וכל `src/features/**`) פונים אך ורק אל `getMechanixDataService()` מתוך `src/services/providerFactory.ts` (אפס ייבואים ישירים של `demoRepository.ts` בשכבת ה־UI).
- `resolveDataProviderMode()` קורא את `VITE_DATA_MODE` (`demo` כברירת מחדל, `api` בהגדרה מפורשת; ערך לא תקין נכשל סגור).
- במצב `api`, `MechanixApiClient` שולח אוטומטית `credentials: 'include'` ו־`x-csrf-token` (מתוך עוגיית `mechanix_csrf`) בכל `POST`/`PATCH`, **ואינו נופל חזרה לדמו בשום שגיאה**.

### 8.2 טבלאות D1 — Batch 5A (מיגרציה תוספתית `0003`) ו־Batch 5B (עתידי)

| ישות / טבלה ב־D1 | מצב | עמודות מפתח וקשרים (Foreign Keys) | אילוצי שלמות עסקית |
| --- | --- | --- | --- |
| `equipment` (אינדקסים תוספתיים) | **Batch 5A (`0003`)** | `equipment_unit_serial_unique (unit_id, serial_number)`, `equipment_unit_asset_unique (unit_id, asset_number)` | נרמול `"" → NULL` בשרת; מניעת כפילויות ללא התנגשות על `NULL` |
| `maintenance_schedules` | **Batch 5A (`0003`)** | `sched_id (PK)`, `unit_id → units`, `eq_id → equipment (RESTRICT)`, `title`, `frequency`, `policy`, `is_external_vendor`, `anchor_iso`, `next_due_iso`, `last_completed_iso`, `template_note`, `is_archived`, `created_at`, `updated_at` | ריבוי תזמונים לציוד יחיד; אינדקסים `(unit_id, eq_id, is_archived)` ו־`(unit_id, next_due_iso)` |
| `inspection_templates` | **Batch 5A (`0003`)** | `template_id (PK)`, `unit_id → units`, `title`, `model`, `equipment_family`, `version`, `items_json`, `is_archived`, `created_at`, `updated_at` | שמירת `version` עולה בלבד; אין עריכה של צילומי ביקורת היסטוריים |
| `signed_inspections` | **Batch 5A (`0003`)** | `inspection_id (PK)`, `unit_id → units`, `eq_id → equipment (RESTRICT)`, `template_id → inspection_templates (RESTRICT)`, `sched_id → maintenance_schedules (SET NULL)`, `template_title_snapshot`, `template_version`, `inspection_date`, `technician_user_id → users`, `signature_name`, `result`, `signature_status`, `failed_items_count`, `items_snapshot_json`, `general_notes`, `signed_at` | **Append-only**, ללא עמודת `corrective_action_id` מעגלית; קישור חד־כיווני דרך `corrective_actions.source_inspection_id` |
| `corrective_actions` | **Batch 5A (`0003`)** | `action_id (PK)`, `unit_id → units`, `eq_id → equipment (RESTRICT)`, `source_inspection_id → signed_inspections (SET NULL)`, `title`, `description`, `severity`, `status`, `due_iso`, `reported_by_user_id → users`, `assignee_name`, `resolution_notes`, `closed_by_user_id → users`, `closed_at`, `linked_alert_id`, `created_at`, `updated_at` | נפרדת מביקורת ומסטטוס ציוד; סגירה רק ב־`approve_corrective_closure` |
| `corrective_action_history` | **Batch 5A (`0003`)** | `history_id (PK)`, `action_id → corrective_actions (CASCADE)`, `actor_user_id → users`, `actor_role`, `action_label`, `note`, `created_at` | Append-only audit trail לטיפול בליקוי |
| `return_to_service_logs` | **Batch 5A (`0003`)** | `rts_id (PK)`, `unit_id → units`, `eq_id → equipment (RESTRICT)`, `previous_status`, `new_status ('active')`, `authorized_by_user_id → users`, `authorized_role`, `reason`, `created_at` | Append-only; `down → active` רק ל־`manager`/`admin` עם נימוק |
| `operational_alerts` | **Batch 5A (`0003`)** | `alert_id (PK)`, `unit_id → units`, `severity`, `title`, `detail`, `target_route`, `eq_id → equipment (SET NULL)`, `source_action_id → corrective_actions (SET NULL)`, `is_resolved`, `created_at` | נסגרת רק בסגירת הפעולה המתקנת המקושרת |
| `alert_reads` | **Batch 5A (`0003`)** | `(alert_id → operational_alerts CASCADE, user_id → users CASCADE) PK`, `read_at` | קריאת התראה מסמנת ב־`alert_reads` בלבד ואינה סוגרת `is_resolved` |
| `equipment_metadata` | **Batch 5B (`0004`)** | `eq_id (PK → equipment CASCADE)`, `unit_id → units`, `service_vendor`, `technical_spec`, `coverage_status`, `form_code`, `maintenance_policy`, `notes`, `updated_at` | שדות מטא־דאטה אופציונליים ללא שינוי עמודות קיימות בטבלת `equipment` |
| `knowledge_entries` | **Batch 5B (`0004`)** | `doc_id (PK)`, `unit_id → units`, `code`, `kind`, `title`, `error_code`, `equipment_family`, `related_model`, `linked_equipment_ids_json`, `summary`, `symptoms_json`, `resolution_instructions_json`, `parts`, `is_archived` | ארכוב/שחזור בלבד; ייחודיות `(unit_id, code)`; שמירת שדה `parts` |
| `contacts` | **Batch 5B (`0004`)** | `contact_id (PK)`, `unit_id → units`, `name`, `role_title`, `department_or_vendor`, `kind`, `phone`, `email`, `linked_equipment_ids_json`, `notes`, `is_archived` | בידוד `unit_id`; תמיכה במספרי טלפון מרובים או ריקים |
| `vendor_certificates` | **Batch 5B (`0004`)** | `cert_id (PK)`, `unit_id → units`, `contact_id → contacts (SET NULL)`, `verification_status`, `verified_by_user_id → users (SET NULL)`, `issued_iso`, `expires_iso`, `is_archived` | נוצר תמיד כ־`pending_verification`; אימות מפורש רק ב־`verify_vendor_certificate` |
| `unit_certificate_settings` | **Batch 5B (`0004`)** | `unit_id (PK → units CASCADE)`, `alert_window_days (1..365)`, `updated_at` | ברירת מחדל `45` ימים; טווח `1–365` |
| `technical_documents` | Batch 5C (עתידי) | `doc_id`, `storage_provider ('none'\|'r2')`, `storage_object_key` | קבצים בינאריים ב־Cloudflare R2 בלבד |

### 8.3 מסלולי REST API (`/api/v1/*`) — מצב מימוש

| תחום | מצב | מסלולי API | הרשאת RBAC (`role_permissions`) | טרנזקציה אטומית (`db.batch`) |
| --- | --- | --- | --- | --- |
| ציוד, מיקומים וקטגוריות | **Batch 5A (מומש)** | `GET /equipment`, `GET /equipment/by-qr/:code`, `GET /equipment/:id`, `POST /equipment`, `PATCH /equipment/:id`, `POST /equipment/:id/archive\|restore`, `GET/POST /locations`, `PATCH /locations/:id`, `POST /locations/:id/archive`, `GET/POST /categories`, `PATCH /categories/:id`, `POST /categories/:id/archive` | קריאה/QR: `view_portal`; כתיבה/ארכוב: `manage_users_and_base_data` | נרמול `"" → NULL`, בדיקת כפילויות `409`, כתיבה + `audit_logs` אטומית |
| תחזוקה מונעת | **Batch 5A (מומש)** | `GET/POST /schedules`, `PATCH /schedules/:id`, `POST /schedules/:id/archive` | קריאה: `view_portal`; כתיבה/ארכוב: `manage_users_and_base_data` | אימות `eq_id` ביחידה, סנכרון `is_unscheduled` + `audit_logs` אטומית |
| ביקורות ותבניות | **Batch 5A (מומש)** | `GET/POST /inspection-templates`, `PATCH /inspection-templates/:id`, `POST /inspection-templates/:id/archive`, `GET/POST /inspections` | תבניות: `manage_users_and_base_data`; חתימה: `execute_inspection` | הרצת `evaluateInspectionCompletion` בשרת + `signed_inspections` + עדכון תזמון + ב־`passed_with_issues` פתיחת `corrective_actions` + `corrective_action_history` + `operational_alerts` + `audit_logs`. **לעולם לא משנה `equipment.status`.** |
| פעולות מתקנות והחזרה לשירות | **Batch 5A (מומש)** | `GET/POST /corrective-actions`, `PATCH /corrective-actions/:id`, `POST /corrective-actions/:id/close`, `GET/POST /return-to-service` | פתיחה/עדכון: `report_corrective_action`; סגירה: `approve_corrective_closure`; RTS מ־`maintenance`: `return_from_maintenance`; RTS מ־`down`: `return_from_down` | סגירה מעדכנת `status='closed'`, היסטוריה, `is_resolved=true` + `audit_logs`; RTS מעדכן `equipment.status='active'`, `return_to_service_logs` + `audit_logs` |
| התראות ומשימות | **Batch 5A (מומש)** | `GET /alerts`, `POST /alerts/:id/read`, `POST /alerts/read-all`, `GET /tasks?range=...` | `view_portal` | קריאת התראה כותבת ל־`alert_reads` בלבד; `tasks` נגזר מ־`corrective_actions` פתוחות + `maintenance_schedules` |
| אנשי קשר, מאגר ידע ואישורי ספקים | **Batch 5B (מומש)** | `GET/POST /contacts`, `PATCH /contacts/:id`, `POST /contacts/:id/archive`, `GET/POST /knowledge`, `PATCH /knowledge/:id`, `POST /knowledge/:id/archive`, `GET/POST /vendor-certificates`, `PUT /vendor-certificates/alert-window`, `PATCH /vendor-certificates/:id`, `POST /vendor-certificates/:id/archive\|verify` | קריאה: `view_portal`; כתיבת ידע/אישורים: `report_corrective_action`; אנשי קשר/ארכוב/חלון התראה: `manage_users_and_base_data`; אימות אישור: `verify_vendor_certificate` | כתיבה + `audit_logs` אטומית; חיפוש גלובלי מאוחד (`equipment` + `knowledge` + `contacts`) |
| מסמכים/R2 והעדפות התראה | Batch 5C (נדחה — `501 NOT_IMPLEMENTED` ב־`ApiMechanixService`) | יתווספו לאחר הקמת R2 | לפי מטריצת `role_permissions` | לפי מפרט שלמות עסקית קיים |

## ניהול קטלוג בפיילוט

במצב API מסכי הציוד וההגדרות קוראים את הזהות וההרשאות ממושב MECHANIX המאומת. בחירת משתמש מקומי וגיבוי הדגמה זמינים במצב דמו בלבד.

הגדרות ← ייבוא נתונים מבוקר מאפשר ייבוא CSV של עד 50 רשומות ציוד באישור מפורש. הנתיב `POST /api/v1/equipment/import` דורש הרשאת `manage_users_and_base_data` ובדיקת CSRF. השרת קובע את היחידה מהמושב, בודק מזהים ומונע דריסה. קטגוריות ומיקומים חסרים, ציוד ללא תזמון ורישום ביקורת נשמרים יחד באצווה אחת ב־D1. במקרה של תקלת תקשורת יש לרענן את הרשימה לפני ניסיון חוזר. תזמונים, ספקים ומסמכים אינם נכללים בייבוא זה.
