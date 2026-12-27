# MECHANIX — מדריך הגדרת Clerk (סביבת פיתוח חינמית)

מסמך זה מתאר את הארכיטקטורה, משתני הסביבה, והצעדים המדויקים שבעל המוצר צריך לבצע ב־Clerk Dashboard עבור סביבת הפיתוח (**Development instance**, מסלול חינמי) של **MECHANIX**.

> **הערה חשובה:** נכון לאבן דרך Milestone 1.8, שילוב Clerk מומש ונבדק מקומית באמצעות מפתחות ו־JWT סינתטיים קריפטוגרפיים (RS256) דרך `@clerk/backend` ו־`@clerk/hono`. **לא בוצע אימות מול instance חי של Clerk** — מצב זה דורש השלמת ההגדרות להלן ע״י בעל המוצר.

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

## 7. מה עדיין פתוח לפני חיבור לייצור

1. יצירת Clerk Development instance ע״י בעל המוצר וביצוע אימות חי (E2E אמיתי מול Clerk).
2. החלטת UI מאושרת לשילוב מסך התחברות עם `@clerk/react` v6 (תואם React 19.3 + Vite 8; בדור SDK זה רכיב `<Show>` מחליף את `<SignedIn>`/`<SignedOut>` של Core 2). טרם הותקן כדי לא להוסיף תלות לא בשימוש לפני שינוי UI.
3. חשיפת נתיב Webhook מאומת Svix (`POST /api/v1/auth/webhooks/clerk`) + Rate Limiting ב־Workers (לוודא שהנתיב ציבורי ומאומת אך ורק ע״י `verifyWebhook` + `CLERK_WEBHOOK_SIGNING_SECRET`).
4. הקמת סביבת staging / D1 / R2 מרוחקות ב־Cloudflare, הרצת מיגרציות ותרגול שחזור מרוחק.
5. הכרעה על שם ה־Worker ב־`wrangler.jsonc` (`"electrocore"` מול `"mechanix"`).
6. החלטה עסקית על אכיפת MFA למשתמשים פריווילגיים (`admin`, `manager`) ומסלול תשלום מתאים לפני עלייה לייצור.
