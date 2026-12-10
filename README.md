# מגירה: מערכת ניהול אישית פרטית

פתקים, משימות, רעיונות ויומן חלומות במקום אחד, יחד עם תוכן שנשאב מ-Gmail, מיומן Google, מאינסטגרם, מיומן Apple (ICS), מ-Google Keep ומקבצים.

## עקרון הפרטיות

- **אין שרת.** האפליקציה היא קבצים סטטיים (HTML, CSS, JS). אין בסיס נתונים מרוחק, אין אנליטיקס ואין עוגיות מעקב.
- **הצפנה מקצה לקצה במכשיר.** כל פריט מוצפן ב-AES-256-GCM לפני שהוא נשמר ב-IndexedDB של הדפדפן. המפתח נגזר מהסיסמה שלך (PBKDF2-SHA256, 600,000 סבבים) ונמצא בזיכרון רק כשהמגירה פתוחה.
- **Google ו-Apple רק מזהים אותך.** מזהה הכספת הוא גיבוב של מזהה החשבון, כך שהמייל שלך לא נשמר בגלוי במכשיר.
- **גישה לקריאה בלבד.** ההרשאות ל-Gmail וליומן הן `gmail.readonly` ו-`calendar.readonly`. האסימון נשמר בזיכרון בלבד ומבוטל בנעילה.
- **ייבוא מקומי.** קבצי אינסטגרם, ICS ו-Keep נקראים בדפדפן ולא עולים לשום מקום.
- **CSP קשיח.** מדיניות האבטחה ב-`index.html` מתירה פניות רק ל-Google ול-Apple. הגופנים נטענים מהאתר עצמו.
- **נעילה אוטומטית** אחרי חוסר פעילות (ברירת מחדל: 15 דקות).
- **גיבוי מוצפן** להורדה ושחזור. בלי הסיסמה אי אפשר לקרוא אותו.

> אין שחזור סיסמה, כי אף אחד מלבדך לא מחזיק את המפתח. שמרו את הסיסמה במנהל סיסמאות והורידו גיבוי מדי פעם.

## אפליקציית iPhone

הפרויקט כולל אפליקציית iOS מוכנה להגשה ל-App Store. כל השלבים ב-**[IOS.md](IOS.md)**, והטקסטים וצילומי המסך לחנות בתיקייה `store/`.

## הרצה מקומית

```bash
npm run web
# פתחו http://localhost:8080
```

מצב "בלי חשבון" עובד מיד, בלי שום הגדרה. כדי שההתחברות עם Google תעבוד גם ב-localhost, הוסיפו את `http://localhost:8080` ל-Authorized JavaScript origins (ראו בהמשך).

## פריסה

כל אחסון סטטי עם HTTPS: ‏Cloudflare Pages, ‏Netlify, ‏GitHub Pages או Vercel. מעלים את התיקייה `www` כמו שהיא, בלי build.

## חיבור Google (התחברות + Gmail + יומן)

1. ב-[Google Cloud Console](https://console.cloud.google.com/) צרו פרויקט חדש.
2. **APIs & Services → Library**: הפעילו את **Gmail API** ואת **Google Calendar API**.
3. **OAuth consent screen**: סוג External, הוסיפו את ה-scopes `openid`, `email`, `profile`, `gmail.readonly`, `calendar.readonly`. במצב Testing הוסיפו את עצמכם כ-Test user.
4. **Credentials → Create credentials → OAuth client ID → Web application**. תחת *Authorized JavaScript origins* הוסיפו את כתובת האתר (למשל `https://megira.example.com`) ואת `http://localhost:8080`.
5. העתיקו את ה-Client ID לקובץ `www/js/config.js` בשדה `googleClientId`.

הערה: Google מגדירה את `gmail.readonly` כהרשאה "מוגבלת". לשימוש אישי (עד 100 משתמשי בדיקה) מצב Testing מספיק. כדי לפתוח את האפליקציה לציבור צריך לעבור אימות של Google.

## חיבור Apple (התחברות)

1. דרוש חשבון [Apple Developer](https://developer.apple.com/) (בתשלום שנתי).
2. **Identifiers → App ID** עם היכולת *Sign in with Apple*.
3. **Identifiers → Services ID** (למשל `com.example.megira.web`), הפעילו *Sign in with Apple*, הגדירו את הדומיין ואת ה-Return URL (כתובת האתר המלאה, ב-HTTPS).
4. מלאו ב-`www/js/config.js` את `appleClientId` (ה-Services ID) ואת `appleRedirectUri`.

Apple לא מציעה API ליומן, לפתקים או לתזכורות מאפליקציות ווב. לכן יומן Apple נכנס דרך ייבוא קובץ ICS.

החתימה של Apple מפוענחת בדפדפן ולא מאומתת בשרת (כי אין שרת). זה בסדר כאן: ההגנה על המידע היא ההצפנה בסיסמה, והזהות משמשת רק לבחירת הכספת.

## אינסטגרם

Meta סגרה בדצמבר 2024 את ה-Basic Display API, ואין יותר גישה ישירה לחשבונות אישיים מאפליקציות צד שלישי. הדרך הפרטית והיציבה היא קובץ "הורדת המידע שלך":
הגדרות ← מרכז החשבונות ← המידע וההרשאות שלך ← הורדת המידע שלך ← פורמט JSON. בוחרים במסך "מקורות" את קובצי ה-JSON (שמורים, לייקים, פוסטים).

## מבנה הקוד

| קובץ | תפקיד |
|---|---|
| `www/privacy.html` | מדיניות פרטיות (נדרשת ל-App Store ול-Google) |
| `ios/` | פרויקט Xcode |
| `scripts/configure.mjs` | הגדרת Bundle ID, ‏Team ו-Google |
| `store/` | טקסטים וצילומי מסך לחנות |
| `www/index.html` | המעטפת, CSP, אייקונים |
| `www/css/app.css` | העיצוב (כולל מצב כהה ותצוגת טלפון) |
| `www/js/crypto.js` | גזירת מפתח, הצפנה ופענוח |
| `www/js/db.js` | IndexedDB (עם גיבוי לזיכרון אם הדפדפן חוסם) |
| `www/js/vault.js` | הכספת: יצירה, פתיחה, שמירה, גיבוי, החלפת סיסמה |
| `www/js/auth.js` | התחברות עם Google ו-Apple |
| `www/js/sync.js` | סנכרון Gmail ויומן Google |
| `www/js/importers.js` | ייבוא אינסטגרם, ICS, ‏Google Keep וקבצים |
| `www/js/app.js` | הממשק |
| `www/js/config.js` | מזהי Google ו-Apple שלכם |

## קיצורי מקלדת

- `n` או `מ`: רישום מהיר
- `/`: חיפוש
- ברישום משימה: "מחר" או "היום" בטקסט קובעים תאריך, `!` בסוף מסמן כחשוב, ו-`#תגית` מוסיף תגית.
