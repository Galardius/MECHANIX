# AGENTS.md — כללי עבודה למאגר MECHANIX

קובץ זה מגדיר את כללי החובה המינימליים לסוכני AI ומפתחים. לסקירה כללית ומבנה המאגר ראה `README.md`.

## מצב ברירת מחדל: מהיר ומינימלי
- בצע את השינוי המבוקש ישירות, בלי קריאה מראש של מסמכי תיעוד גדולים (`docs/`).
- **אל תריץ אוטומטית** בדיקות ויזואליות, `test:e2e`, `test:visual`, `check:recovery` או `build` אלא אם המשתמש ביקש זאת במפורש.
- לבדיקת תקינות בסיסית אחרי עריכת קוד, מספיק להריץ `bun run typecheck` (או טסט ממוקד בודד). הבדיקות המלאות רצות אוטומטית ב־GitHub Actions (`ci.yml`) בכל PR ל־`main`.

## כללים עסקיים מחייבים
1. **הפרדת תחומי אחריות:** תכנון תחזוקה, ביצוע ביקורת, תוצאת ביקורת (`passed` / `passed_with_issues`), סטטוס ציוד (`active` / `maintenance` / `down`), פעולות מתקנות (`Corrective Action`), והחזרה לשירות (`Return to Service`) הם תהליכים נפרדים.
2. **ליקויים:** `passed_with_issues` מוצג כ־**`בוצעה עם ליקויים`** בנפרד מסטטוס החתימה **`חתום ומתויק`**. פריט `fail` לעולם אינו מוצג כתקין.
3. **חתימה והחזרה לשירות:** חתימה דורשת לחיצה מפורשת ולעולם אינה מחזירה ציוד אוטומטית ל־`active`. החזרה מ־`down` דורשת `manager`/`admin` עם נימוק; מ־`maintenance` דורשת `technician`/`manager`/`admin` עם נימוק.
4. **NA ושעון מערכת:** אי אפשר להשלים ביקורת שכל סעיפיה `na`. כל חישוב תאריך עובר דרך `shared/domain/clock.ts` (`Asia/Jerusalem`), לא `new Date()` ישיר.
5. **שקיפות זהות:** אל תציג מספרי גרסה של האפליקציה ב־UI. אין fallback שקט בחיפוש QR (אפס התאמות חוסם; ריבוי התאמות דורש בחירה).

## אילוצי הנדסה
- **מחסנית:** React 19, TypeScript (strict), Vite 8, Tailwind CSS v4, shadcn/ui מקומי (`src/components/ui/`), Lucide React (`strokeWidth={1.75}`), TanStack Router/Query/Table, React Hook Form, Zod, Cloudflare Workers + Hono + Drizzle ORM + D1.
- **מנהל חבילות יחיד:** `bun` (`bun.lock`). אין ליצור lockfiles אחרים.
- **אחסון מקומי מבודד:** `mechanix_2_ui_prefs_v1` (העדפות UI), `mechanix_2_demo_inspection_drafts_v1` (טיוטות ביקורת בדמו), ו־`mechanix_2_demo_ops_v1` (מצב תפעולי בדמו).
- **נתוני דמו:** `src/services/demoFixtures.ts` בלבד — אין לייבא נתוני ייצור או פרטים אישיים.
- **ללא החלשות:** אין `any`, אין ביטול חוקי lint גלובלית, ואין להוסיף קבצי `.md` מיותרים בשורש המאגר.

## Git והגנה על הייצור
- בצע `commit` ו־`push` ל־`main` כשהמשתמש מבקש או מאשר זאת; הימנע מפקודות הרסניות (`reset --hard`, `force push`) בלי אישור מפורש.
- אין לשנות או למחוק את ענף הגיבוי `backup/pre-rebuild-7630c97`.
- אין לשנות אוטומטית את `"name"` ב־`wrangler.jsonc` (`"mechanix"`) ללא תיאום מול הגדרות הפריסה ב־Cloudflare.
