# MECHANIX

פורטל ניהול ותחזוקת מערכות אלקטרו־מכניות

ממשק הדגמה בעברית עם נתונים מבודדים. אין להזין מידע אישי או להשתמש בחתימות ההדגמה לצורך תיעוד תפעולי. נתוני המערכת הקודמת אינם מיובאים.

## פיתוח ובדיקות

- `bun install --frozen-lockfile`
- `bun run dev`
- `bun run check`
- `bun run test:e2e` דורש Chromium של Playwright
- `bun run build` מכין את תיקיית dist עבור Cloudflare Workers

הגדרות הפריסה הקיימות נשמרות בקובץ wrangler.jsonc. תיעוד מערכת העיצוב נמצא תחת docs/design-system. ממצאי בדיקות הקטלוג נמצאים תחת docs/data.
