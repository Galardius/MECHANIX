# MECHANIX — מדריך הגדרת Clerk (סביבת פיתוח חינמית)

מסמך זה מתאר את הארכיטקטורה, משתני הסביבה, והצעדים המדויקים שבעל המוצר צריך לבצע ב־Clerk Dashboard עבור סביבת הפיתוח (**Development instance**, מסלול חינמי) של **MECHANIX**.

> **הערת סטטוס (עודכן 31 בדצמבר 2026):** מסמך זה מתאר את שילוב Clerk כפי שהוא ממומש כיום בקוד (`server/auth/`, באמצעות `@clerk/backend` ו־`@clerk/hono`), והוא מעודכן מול המימוש הנוכחי. האתר החי (`https://mechanix.barzilai.workers.dev`) מחובר ועובד עם נתוני API — אומת בבדיקת האתר החי ב־31 בדצמבר 2026 (פרופיל משתמש אמיתי ו־161 רשומות ציוד מהשרת). ההגדרות להלן הן הצעדים שבעל המוצר מבצע ב־Clerk Dashboard; הגדרות ה־Dashboard עצמן אינן ניתנות לאימות מהמאגר, והמסמך עצמו אינו מהווה אישור לאימות מול instance חי של Clerk.

---

## 1. חלוקת אחריות (Separation of Concerns)

| תחום | Clerk (ספק זהות חיצוני) | MECHANIX (שרת D1 / Hono) |
| --- | --- | --- |
| אימות זהות, סיסמאות ושחזור סיסמה | כן | לא |
| גורמי אימות נוספים (MFA / TOTP) | כן | מדיניות מוכנה לאכיפה עתידית |
| מחזור חיי זהות חיצונית / ביטול מושב אצל הספק | כן | סנכרון ביטול מקומי |
| רשומות משתמשים פנימיות (`users`) | לא | כן |
| תפקידים והרשאות (`roles`, `role_permissions`) | לא | כן (מקור אמת יחיד) |
| בידוד יחידות (`units`, `sessions.unit_id`) | לא | כן |
| חתימות ביקורת, ציוד ותחזוקה | לא | כן |
| יומן ביקורת (`audit_logs`) | לא | כן |

אין לסמוך על תפקידים (`role`), הרשאות, `unit_id`, מטא־דאטה ציבורית או `email` שמגיעים מ־JWT של הלקוח או מהספק לצורך מתן גישה או קישור אוטומטי.

---

## 2. מיפוי זהויות תלוי־ספק (`user_identities`)

המיגרציה ההיסטורית `0000` / `0001` נשארה ללא שינוי. מיגרציה `0002_yummy_rocket_racer.sql` מוסיפה:
- טבלה `user_identities` עם עמודות `identity_id`, `user_id`, `provider_id`, `issuer`, `subject`, `mapped_by_user_id`, `is_active`, `created_at`, `updated_at`.
- אילוצי ייחודיות:
  - `(issuer, subject)` — מונע התנגשות מזהי `sub` זהים בין מופעים/ספקים (לדוגמה Clerk dev מול Clerk prod מול SSO/OIDC ארגוני עתידי).
  - `(provider_id, issuer, subject)` — תמיכה מלאה בריבוי ספקים למשתמש פנימי יחיד.
- אין קישור אוטומטי לפי כתובת אימייל — כל זהות חייבת מיפוי מפורש ע״י `admin` בלבד (`AuthService.mapUserIdentity`).
- עמודות חדשות (nullable, תואמות לאחור) ב־`sessions`: `identity_provider_id`, `identity_issuer`, `provider_session_hash` (גיבוב SHA-256 של `${issuer}\0${sid}` בלבד), ו־`revocation_reason`.

---

## 3. סנכרון מושבים ומניעת שחזור שקט (Anti-Replay)

- **כניסה (`POST /api/v1/auth/clerk/exchange`):** מופעלת רק כאשר `AUTH_MODE="clerk"` (במצב ברירת המחדל `demo` מחזירה `404`). מאמתת חתימה, `iss`, `azp`, `exp`, `nbf`, `iat`, `sub`, `sid`, דוחה `sts === "pending"`, מאתרת מיפוי מפורש ב־`user_identities`, ובודקת שלא קיים מושב מבוטל עבור אותו `provider_session_hash`. אם הכל תקין — מנפיקה עוגיות `mechanix_session` (`HttpOnly`, `SameSite=Lax`, `Secure` מחוץ ל־dev/test) ו־`mechanix_csrf`.
- **יציאה (`POST /api/v1/auth/clerk/logout`):** מבטלת את המושב המקומי עם `revocation_reason = 'logout'` ומנקה עוגיות. אותו `sid` מ־Clerk **לא יכול** ליצור מחדש מושב ב־MECHANIX — נדרשת התחברות חדשה אצל Clerk.
- **ביטול מקומי / מנהלי / שינוי תפקיד / העברת יחידה / השבתת משתמש:** כל פעולה מבטלת אטומית את המושבים הפעילים עם `revocation_reason` מפורש וחוסמת שחזור שקט מאותו `sid`.
- **סנכרון מצד הספק (Webhooks עתידי):** `AuthService.syncProviderSessionRevoked` ו־`AuthService.syncProviderUserDisabled` מוכנים לאימות חתימת Svix דרך `@clerk/backend/webhooks` (`verifyWebhook`).
- **כישלון סגור (Fail Closed):** הגדרת `AUTH_MODE="clerk"` ללא מפתחות, `issuer` תקין (`https://`) או `CLERK_AUTHORIZED_PARTIES` מפורשים (ללא `*` או `null`) מחזירה `503` ואינה חוזרת למצב דמו.

---

## 4. משתני סביבה נדרשים

ראה תבנית מלאה ב־`.env.example` (שמור את הערכים האמיתיים רק ב־`.env.local` / `.dev.vars` שאינם נכנסים ל־Git):

### צד לקוח (חשופים ב־Vite — ללא סודות!)
- `VITE_AUTH_MODE=demo` (ברירת מחדל; שנה ל־`clerk` רק בעת בדיקה חיה מתואמת)
- `VITE_CLERK_PUBLISHABLE_KEY=pk_test_...`

### צד שרת (Cloudflare Workers / `.dev.vars` — סודי!)
- `AUTH_MODE=demo` (ברירת מחדל; שנה ל־`clerk` רק עם כל המשתנים הבאים)
- `CLERK_SECRET_KEY=sk_test_...` (**לעולם לא לחשוף ב־Vite!**)
- `CLERK_PUBLISHABLE_KEY=pk_test_...` (נדרש עבור `@clerk/hono` `clerkMiddleware()`)
- `CLERK_ISSUER=https://<your-instance>.clerk.accounts.dev`
- `CLERK_AUTHORIZED_PARTIES=http://localhost:3000` (בפיתוח מקומי; `https://...` בסביבות מרוחקות)
- `CLERK_JWT_KEY=` (אופציונלי — מפתח ציבורי PEM לאימות ללא רשת; תואם RSA-2048/3072 עם `@clerk/backend@3.41.0`, ותומך בשני מפתחות מופרדים בפסיק לרוטציה ללא השבתה)
- `CLERK_WEBHOOK_SIGNING_SECRET=` (אופציונלי — עבור סנכרון Webhooks עתידי)

> **הערת Cloudflare Workers / Wrangler:** כאשר קובץ `.dev.vars` קיים, Wrangler מתעלם מקובץ `.env` וקורא משתני שרת מ־`.dev.vars` בלבד. שמירת סודות ב־`.dev.vars` ומשתני לקוח (`VITE_*`) ב־`.env.local` שומרת על הפרדה מלאה ומונעת חשיפת `CLERK_SECRET_KEY` ל־Vite.

---

## 5. צעדי הגדרה לבעל המוצר ב־Clerk Dashboard (מסלול חינמי — Development)

1. היכנסו ל־Clerk Dashboard וצרו אפליקציה חדשה בשם `MECHANIX Dev`.
2. **אסטרטגיות אימות (User & authentication → Email, phone, username):**
   - הפעילו **Email address** + **Password** בלבד.
   - השביתו **Username** / **Phone** אם אינם נדרשים.
3. **ספקי כניסה חברתיים (SSO / Social connections):**
   - ודאו שכל הספקים החברתיים (Google, GitHub, Apple וכו') **מושבתים**.
4. **מצב גישה — הזמנה בלבד (Access mode / Restrictions):**
   - בחרו **Invite-only** (חסימת הרשמה ציבורית). שמרו שינויים.
   - הערה: במצב `Invite-only`, אין צורך ב־Allowlist — רק משתמשים שהוזמנו או נוצרו ידנית ע״י מנהל יכולים להיכנס.
5. **העתקת מפתחות ו־Issuer (API keys):**
   - העתיקו **Publishable key** (`pk_test_...`) → `VITE_CLERK_PUBLISHABLE_KEY` וגם `CLERK_PUBLISHABLE_KEY`.
   - העתיקו **Secret key** (`sk_test_...`) → `CLERK_SECRET_KEY` (בשרת / `.dev.vars` בלבד!).
   - העתיקו **Frontend API URL** (לדוגמה `https://<slug>.clerk.accounts.dev`) → `CLERK_ISSUER`.
   - (אופציונלי) לחצו **Show JWT public key** והעתיקו **PEM Public Key** → `CLERK_JWT_KEY`.
6. **Authorized Parties / Allowed Origins:**
   - הגדירו `CLERK_AUTHORIZED_PARTIES=http://localhost:3000` בפיתוח מקומי (השתמשו במקור מדויק ללא `/` בסוף וללא `*`).
7. **יצירת משתמש בדיקה סינתטי ומיפוי מפורש:**
   - הזמינו משתמש בדיקה (לא פרטים אמיתיים של עובד/בית חולים).
   - העתיקו את ה־User ID (`user_...`) מ־Clerk Dashboard.
   - בצעו מיפוי מפורש ב־`user_identities` עם `(provider_id='clerk', issuer=CLERK_ISSUER, subject='user_...')` מול `user_id` קיים ב־MECHANIX (למשל דרך פעולת `admin` מבוקרת ב־`AuthService.mapUserIdentity`).
8. **הרצה מקומית (בעת בדיקה חיה):**
   - הריצו Worker מקומי עם `wrangler dev --config wrangler.dev.jsonc` לאחר מילוי `.dev.vars`.
   - **לעולם** אל תעלו `.dev.vars` או `.env.local` ל־Git.
   - המתאם דוחה גם אסימוני התחזות (הנושאים claim מסוג `act`) כדי לשמור על ייחוס חד־משמעי של חתימות ויומן ביקורת.

---

## 6. הבדלי מסלול חינמי מול מסלול בתשלום (Production Readiness)

| יכולת | זמינות ב־Development חינמי | דרישה ל־Production |
| --- | --- | --- |
| Email + Password | זמין | זמין במסלול Free / Hobby |
| Invite-only (חסימת הרשמה ציבורית) | זמין | יש לאמת מגבלות כמות משתמשים לפני ייצור |
| כיבוי Social logins | זמין | זמין |
| אימות JWT / `verifyToken` / `@clerk/hono` | זמין | זמין |
| **MFA (TOTP / SMS / Backup codes)** | ניתן לניסיון חינם ב־Development בלבד | **דורש מסלול בתשלום (Pro) ב־Production** |
| **Enterprise SSO / SAML / OIDC ארגוני** | תמיכה בסיסית לבדיקה | דורש תמחור Pro / Enterprise (תוספת פר־חיבור) |
| Custom Domain / Production Security | Development מוגבל לדומיין `.clerk.accounts.dev` | דורש instance של Production ודומיין מאומת |

**לא נרכש ולא הופעל שום פיצ'ר בתשלום במסגרת אבן דרך זו.**

---

## 7. שילוב Frontend ומסך כניסה (Milestone 1.9)

- **חבילה מותקנת:** `@clerk/react@6.22.4` (Core 3 Signal-based `useSignIn()`, תואם React 19 ו־Vite 8).
- **אתחול מותנה (`src/app/providers/AuthProvider.tsx`):** `<ClerkProvider>` נטען **רק** כאשר `VITE_AUTH_MODE=clerk` וקיים `VITE_CLERK_PUBLISHABLE_KEY` תקין (`pk_*`). במצב `demo` (ברירת מחדל) Clerk אינו נטען כלל. תצורה חסרה/פגומה או דליפת `sk_*` נכשלות סגור (`misconfigured`) ללא fallback לדמו.
- **מסלול כניסה רשמי (`src/features/auth/LoginFormView.tsx`, `ClerkLoginFlow.tsx`, `LoginPage.tsx`):**
  - עברית ו־RTL מובנה, כרטיס יחיד ומאופק עם טוקנים ורכיבים קיימים בלבד.
  - כולל: `MECHANIX` wordmark, כותרת `כניסה למערכת`, `כתובת דוא״ל`, `סיסמה` עם כפתור הצגה/הסתרה נגיש, כפתור `כניסה`, ו־`שכחת סיסמה?` (`resetPasswordEmailCode`).
  - תומך באתגרי `needs_second_factor` (TOTP / email / phone / backup code) וב־`needs_client_trust` (מכשיר חדש) ללא עקיפה.
  - ללא הרשמה ציבורית, ללא כפתורי רשתות חברתיות, ללא גישה אנונימית וללא מספרי גרסה.
- **ניהול מושב והגנת נתיבים (`src/components/auth/AuthGuard.tsx`, `src/services/authClient.ts`):**
  - זהות Clerk תקפה **לעולם אינה** פותחת גישה לבדה; נדרש מושב MECHANIX מאומת (`/api/v1/me` או `POST /api/v1/auth/clerk/exchange`).
  - שמירת יעד פנימי בטוח (`sanitizeReturnTo`), מניעת כפילות `exchange`, סנכרון יציאה/ביטול בין לשוניות (`BroadcastChannel('mechanix_auth_events_v1')` ללא אסימונים או PII), ומניעת שחזור שקט מאותו `sid` מבוטל.
  - ניקוי מטמון `QueryClient` ביציאה/החלפת זהות תוך שימור `mechanix_2_ui_prefs_v1` ו־`mechanix_2_demo_inspection_drafts_v1`.

## 8. הרצה מקומית ומיפוי זהות אידמפוטנטי

1. שמרו משתני לקוח בלבד ב־`.env.local` (לא ב־Git): `VITE_AUTH_MODE=clerk` ו־`VITE_CLERK_PUBLISHABLE_KEY=pk_test_...`.
2. שמרו סודות שרת בלבד ב־`.dev.vars` (לא ב־Git): `AUTH_MODE=clerk`, `CLERK_SECRET_KEY=sk_test_...`, `CLERK_PUBLISHABLE_KEY=pk_test_...`, `CLERK_ISSUER=https://<instance>.clerk.accounts.dev`, `CLERK_AUTHORIZED_PARTIES=http://localhost:3000`.
3. הריצו API מקומי (D1 מקומי): `bun x wrangler dev --config wrangler.dev.jsonc --port 8787`.
4. הריצו Frontend מקומי (עם proxy `/api` אל `http://127.0.0.1:8787`): `bun run dev`.
5. מיפוי מפורש של זהות בדיקה סינתטית למשתמש קיים פעיל במסד SQLite מקומי (ללא יצירת משתמשים או קישור לפי אימייל):
   ```bash
   bun run db:map-identity -- \
     --db <path-to-local-d1.sqlite> \
     --provider clerk \
     --issuer https://<instance>.clerk.accounts.dev \
     --subject user_<synthetic_id> \
     --user-id <existing_active_user_id> \
     --mapped-by <existing_active_admin_user_id> \
     --dry-run
   ```
   לאחר אימות הפלט, הסירו `--dry-run`. הסקריפט אידמפוטנטי, דוחה `--remote`, דורש מנהל פעיל (`admin`) ומתעד רשומת `identity:mapped` ב־`audit_logs`.

## 9. ממצאי בדיקה לקריאה בלבד של Clerk Development instance וצעדים שנותרו לבעל המוצר

> **סטטוס (31 בדצמבר 2026):** האתר החי מחובר ועובד עם נתוני API (ראה הערת הסטטוס בראש המסמך). הממצאים שלהלן נאספו מבדיקת ה־Development instance בעבר; צעדים התלויים בהגדרות Clerk Dashboard לא אומתו מהמאגר, ויש לאמת אותם ב־Dashboard עצמו לפני שמסמנים אותם כסגורים.

בבדיקה לקריאה בלבד של אפליקציית ה־Development ב־Clerk (מזהים מנוהלים מחוץ ל־Git):
- **תקין:** כל ספקי OAuth החברתיים מושבתים (`enabled: false`), סיסמה מופעלת ונדרשת (`min_length: 15`), `device_trust` פעיל.
- **נדרשת פעולת בעל מוצר (לא שונה מרחוק ללא אישור):**
  1. **מצב גישה (`auth_access_control.sign_up_mode`):** יש לוודא העברה מ־`public` ל־**Invite-only / Restricted** ב־Clerk Dashboard. (לא אומת מהמאגר — הגדרת Dashboard.)
  2. **אסטרטגיות דוא״ל (`auth_email.sign_in_strategies`):** `email_code` פעיל לצד סיסמה — מומלץ לאמת אם להשאיר סיסמה בלבד או גם קוד חד־פעמי. (לא אומת מהמאגר — הגדרת Dashboard.)
  3. **הוספת מפתחות מקומיים:** הזנת `VITE_CLERK_PUBLISHABLE_KEY` ב־`.env.local` ו־`CLERK_SECRET_KEY`/`CLERK_PUBLISHABLE_KEY`/`CLERK_ISSUER`/`CLERK_AUTHORIZED_PARTIES` ב־`.dev.vars`.
  4. **משתמש בדיקה סינתטי ומיפוי מפורש:** יצירת משתמש סינתטי אחד (ללא פרטים אמיתיים) ומיפויו באמצעות `bun run db:map-identity`.
  5. **אימות חי מקצה לקצה:** בדיקת כניסה, רענון דף, שחזור סיסמה, אתגר מכשיר חדש (`needs_client_trust`), יציאה, ודחיית זהות לא ממופה מול השרת המקומי.

## 10. מה עדיין פתוח

האתר החי מחובר ועובד עם נתוני API (אומת ב־31 בדצמבר 2026), ולכן סעיף זה אינו מתאר עוד מצב "לפני חיבור לייצור". הפריט הפתוח היחיד שניתן לאמת מהמאגר:

1. **נתיב Webhook של Clerk עדיין לא קיים:** `POST /api/v1/auth/webhooks/clerk` אינו מוגדר ב־`server/routes/authRoutes.ts` (הנתיבים הקיימים הם health, ‏`auth/clerk/exchange`, ‏`auth/clerk/logout`, ‏`me`, ‏`team`). המתודות `AuthService.syncProviderSessionRevoked` ו־`AuthService.syncProviderUserDisabled` מוכנות לחיבור (סעיף 3). בעת החיבור: לחשוף נתיב Webhook מאומת Svix + Rate Limiting ב־Workers, ולוודא שהנתיב ציבורי ומאומת אך ורק ע״י `verifyWebhook` + `CLERK_WEBHOOK_SIGNING_SECRET`.

פריטים התלויים בהגדרות חוץ־מאגר, שלא אומתו מהמאגר (לאמת ב־Clerk Dashboard / Cloudflare):

- מצב הגישה Invite-only ושאר הקשחות ה־instance ב־Clerk Dashboard (סעיף 9 לעיל), וכן אימות חי מלא מקצה לקצה (שחזור סיסמה, אתגר מכשיר חדש, דחיית זהות לא ממופה).
- התאמת שם ה־Worker ב־`wrangler.jsonc` (`"mechanix"`) מול הגדרות הפריסה ב־Cloudflare.
- החלטה עסקית על אכיפת MFA למשתמשים פריווילגיים (`admin`, `manager`) ומסלול תשלום מתאים.
