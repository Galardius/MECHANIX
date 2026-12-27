# DESIGN_TOKENS.md — מערכת העיצוב וממשל חזותי (MECHANIX)

מסמך זה הוא מקור האמת לשפה החזותית המאושרת של אפליקציית **MECHANIX** הבנויה מחדש (Milestone 1.4). הוא מתואם עם `docs/design-system/DESIGN_CONTRACT.md` ונאכף אוטומטית על ידי `scripts/design-governance-check.mjs` (`bun run check:design`).

> מסמך ה־`DESIGN_TOKENS_44139ee7.md` תחת `docs/archive/aistudio/` הוא תיעוד היסטורי של האפליקציה הישנה ואינו גובר על הגדרות היעד והמימוש הנוכחי להלן.

---

## 1. פילוסופיה ועקרונות עיצוב מאושרים

- **Modern Minimal SaaS + Enterprise Technical Software** — צפיפות מידע מאוזנת, נוחות דסקטופ ומובייל, רעש חזותי מינימלי.
- **Soft Elevation** — היררכיה עדינה באמצעות שכבות משטח, קווים דקים (`1px`), גרדיאנטים אנכיים מתונים וצללים רכים.
- **RTL עברי מובנה** — `lang="he"` ו־`dir="rtl"` על `<html>`; מאפייני CSS לוגיים (`margin-inline`, `padding-inline`, `inset-inline-*`, `border-inline-*`, `text-align: start/end`).
- **אין מספרי גרסה בממשק** ו**אין הסתרת גלישה גלובלית** (`overflow-x: hidden/clip` על `html`/`body` אסור לחלוטין).
- **בידול קודי זיהוי (`.mech-code`)** — `JetBrains Mono Variable`, `tabular-nums`, `direction: ltr`, `unicode-bidi: isolate`.

---

## 2. ארכיטקטורת טוקנים תלת־שכבתית

1. **Primitive tokens (`src/styles/tokens.css`, `src/styles/typography.css`)**: ריווח, רדיוס, גדלי אייקון, מידות מעטפת, גבהי פקדים, סקאלת טיפוגרפיה, משכי תנועה, שכבות `z-index`.
2. **Semantic tokens (`src/styles/themes/*.css`, `src/styles/status.css`)**: תפקידי משטח, טקסט, פעולה, גבול, שדה, פוקוס, סרגל צד וצבעים תפעוליים/תדירותיים בלתי תלויים.
3. **Component tokens (`src/styles/globals.css`, `src/styles/shadows.css`, `src/styles/animations.css`)**: `.mech-card`, `.mech-btn-primary`, `.mech-btn-secondary`, `.mech-btn-destructive`, `.mech-field`, `.mech-tab-trigger`, `.mech-nav-active`, `.mech-wordmark`, `.mech-code`, `.mech-animate-*`.

---

## 3. ערכות צבע ומצבי תצוגה

- **ערכת ברירת מחדל:** `mechanix-blue`
- **מצב ברירת מחדל:** `system` (תמיכה מלאה ב־`light`, `dark`, `system`)
- **מפתח שמירה:** `mechanix_2_ui_prefs_v1` (נשמר נפרד מנתוני דומיין ומוחל לפני ציור ראשון ב־`index.html`)

| מזהה ערכה | שם | אופי |
| --- | --- | --- |
| `mechanix-blue` | `Mechanix Blue` | ברירת מחדל |
| `ice-blue` | `Ice Blue` | תכלת קליני |
| `graphite` | `Graphite` | גרפיט טכני |
| `neutral` | `Neutral` | ניטרלי מאוזן |

- לכל 4 הערכות חוזה טוקנים סמנטיים זהה ב־Light וב־Dark (נאכף אוטומטית ב־`check:design`).
- בחירת ערכת צבע **לעולם אינה משנה** גאומטריה, מידות, או משמעות של סטטוסים תפעוליים ותדירויות.

---

## 4. צבעים תפעוליים ותדירויות (`src/styles/status.css`)

מוגדרים בנפרד מהערכות (Light + Dark) ונעולים מפני דריסה ע״י קבצי palette:

- **סטטוסים תפעוליים:** `--status-success`, `--status-warning`, `--status-error`, `--status-info`, `--status-archived` (כולל `-bg`, `-border`, `-fg`).
- **תדירויות תחזוקה (נפרד מסטטוס):** `--freq-monthly` (ירוק), `--freq-quarterly` (כתום), `--freq-annual` (כחול), `--freq-exceptional` (אפור), כולל `-bg`, `-border`, `-fg`.
- צבע לעולם אינו מוצג לבדו — תמיד לצד תווית מילולית או אייקון ברור.

---

## 5. מידות מעטפת מאושרות (`src/styles/tokens.css`)

| טוקן | דסקטופ (`>= 1024px`) | מובייל (`< 1024px`) |
| --- | --- | --- |
| `--sidebar-width` | `232px` (`14.5rem`) | מגירת ניווט עד `320px` (`--mobile-drawer-max: 20rem`) |
| `--sidebar-width-collapsed` | `64px` (`4rem`) | — |
| `--header-height` | `64px` (`4rem`) | `56px` (`3.5rem`) + שורת חיפוש מתקפלת |
| `--bottom-nav-height` | מוסתר | `64px` (`4rem`) + `env(safe-area-inset-bottom)` |
| `--search-max-w` | `560px` (`35rem`) | רוחב מלא (`min-h: 44px`) |
| `--avatar-size` | `34px` (`2.125rem`) | `32px` (`2rem`) |
| `--page-padding` | `24px` (`1.5rem`) | `16px` (`1rem`) |
| `--card-padding` | `20px` (`1.25rem`) | `16px` (`1rem`) |
| `--card-gap` | `16px` (`1rem`) | `12px` (`0.75rem`) |
| `--max-w-dashboard` | `1600px` (`100rem`) | רוחב מלא |

---

## 6. טיפוגרפיה (אחסון מקומי מלא, ללא CDN)

- **ממשק ראשי (`--font-sans`):** `Heebo Variable` (`@fontsource-variable/heebo`)
- **מזהים וקודים (`--font-mono`):** `JetBrains Mono Variable` (`@fontsource-variable/jetbrains-mono`)
- **לוגוטייפ (`--font-wordmark`):** `Play` משקל `700` (`@fontsource/play/700.css`) — `22px` דסקטופ / `20px` מובייל
- **סקאלה (`src/styles/typography.css`):** `--fs-page-title` (`26px`/`22px`), `--fs-section-title` (`20px`/`18px`), `--fs-card-title` (`16px`), `--fs-body` (`15px`), `--fs-nav` / `--fs-button` / `--fs-table` (`14px`), `--fs-input` (`14px`/`16px` מובייל למניעת zoom ב־iOS), `--fs-secondary` (`13px`), `--fs-badge` (`12px`), `--fs-metric` (`28px`/`24px`).
- **הגדלת טקסט אישית:** `data-text-size` → `small` (`0.93`), `default` (`1`), `large` (`1.125`).

---

## 7. ריווח, רדיוס, צללים ואייקונים

- **ריווח (בסיס 4px):** `--space-1` (`4px`), `--space-2` (`8px`), `--space-3` (`12px`), `--space-4` (`16px`), `--space-5` (`20px`), `--space-6` (`24px`), `--space-8` (`32px`), `--space-12` (`48px`).
- **רדיוס:** checkbox `4px`, tooltip `6px`, nav/btn-sm `8px`, btn/input `10px` (מובייל input `12px`), card/dropdown `12px`, scan `14px`, dialog `16px`, sheet-top `20px`, badge `9999px`.
- **צללים (`src/styles/shadows.css`):** `--shadow-xs`, `--shadow-header-scrolled`, `--shadow-bottom-nav`, `--shadow-card`, `--shadow-popover`, `--shadow-dialog`, `--shadow-button-primary`, `--shadow-button-secondary`, `--shadow-field-inset`, `--shadow-tab-active`, `--shadow-nav-active` (ב־Light ו־Dark).
- **אייקונים:** `lucide-react` בלבד, `strokeWidth={1.75}` (`ICON_STROKE_WIDTH`). גדלים: inline `14px`, sm `16px`, btn `18px`, nav/header `20px`, mobile-nav `22px`, quick `24px`, empty `40px`.

---

## 8. צפיפות, תנועה, נגישות והדפסה

- **צפיפות (`data-density`):** `compact` (`36px` שורת טבלה), `default` (`48px`), `comfortable` (`56px`).
- **תנועה (`src/styles/animations.css`):** `--duration-fast: 140ms`, `--duration-default: 220ms`, `--duration-slow: 240ms`. כיבוד מלא של `prefers-reduced-motion: reduce` וגם `data-reduced-motion="true"`.
- **נגישות:** יעד `WCAG 2.2 AA`, פוקוס מקלדת גלוי (`:focus-visible` עם `--ring`), Radix `RadioGroup` לניווט חיצים ב־RTL, `aria-sort` בכותרות טבלה, `<output>` ב־`LoadingState`, לכידת והחזרת פוקוס בדיאלוגים. בדיקות `axe-core` אינן תחליף לאימות ידני מלא.
- **הדפסת A4 (`src/styles/globals.css`):** רקע לבן, טקסט כהה, ביטול צללים ו־`.no-print`.

---

## 9. שימוש חוזר ברכיבים וכלל החלטה

לפני כל שינוי חזותי, חובה להשתמש ברכיבים וב־variants הקיימים (`Button`, `Separator`, `Card`, `Badge`, `Alert`, `DialogLayout`, `Sheet`, `DataTable`, `FormLayout`, `PageContainer`, `PageHeader`, `PageToolbar`). אסור להכניס צבעי HEX/RGB/HSL/OKLCH לרכיבי React או לקבצי feature/component/layout.

---

## 10. רגרסיה חזותית וממשל אוטומטי

- **בדיקות ממשל (`bun run check:design`):** מאמתות RTL, אי־הסתרת overflow גלובלי, היעדר CDN לגופנים, מידות מעטפת/ריווח/רדיוס/אייקון/תנועה, חוזה טיפוגרפיה וצללים, סימטריית 4 הערכות, אי־דריסת טוקני סטטוס ותדירות, היעדר טוקנים כפולים בבלוק, תקינות הפניות `var(--*)`, היעדר צבעים קשיחים ב־TS/TSX, ובידוד `public/` ו־`dist/` מתיעוד פרטי ומ־`DesignSystemPreview`.
- **צילומי מעטפת טכניים (`visual-review/shell/`):** `shell-header-desktop.png`, `shell-sidebar.png`, `shell-header-mobile.png`, `shell-mobile-nav.png`.
- **צילומי מועמדים (`visual-review/candidates/`):** לא מאושרים אוטומטית (ב־`.gitignore`).
- **צילומי ייחוס מאושרים (`visual-review/approved/`):** ריקים בשלב זה — ממתינים לאישור חזותי מפורש של מסכים מלאים.
- **הבדל רינדור גופנים בלינוקס:** צילומי הייחוס צולמו עם `rgba=none` (grayscale font smoothing). במכונות Linux שמפעילות `10-sub-pixel-rgb.conf`, נצפה הפרש subpixel LCD אנטי־אליאסינג בלבד סביב אותיות; הרצה עם Fontconfig שמגדיר `rgba=none` מפיקה התאמה של בייט־לבייט. אין להחליף צילומי ייחוס או להרחיב ספי השוואה.

---

## 11. החלטות עיצוב מאושרות מול שיפורים קוסמטיים שנדחו

- **מאושר ונעול:** כיוון חזותי כללי, מעטפת RTL, כותרת, סרגל צד, ניווט תחתון, חיפוש גלובלי, פרופורציות כרטיסים/כפתורים/שדות, 4 ערכות צבע, מצבי בהיר/כהה/מערכת, צפיפות, גודל טקסט והפחתת תנועה.
- **מסך כניסה רשמי (Milestone 1.9 — מועמד לבדיקה חזותית):** נבנה על גבי הטוקנים והרכיבים הקיימים בלבד (`mech-wordmark`, `Card`, `FormField`, `Input`, `Button`, `Alert`, `light`/`dark`, `320px–1920px`), ללא הוספת טוקנים גלובליים חדשים וללא עיצוב מחדש של מסכים קיימים. צילומי המועמדים מופקים תחת `visual-review/candidates/login-*.png` וטרם אושרו ל־`visual-review/approved/`.
- **נדחה לאבן דרך מאוחרת:** ליטושים קוסמטיים מינוריים (כגון ריטוש ריווח נקודתי או חידוד סגנוני), בכפוף לאישור מפורש של בעל המוצר.
