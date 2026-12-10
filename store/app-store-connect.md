# מגירה: כל מה שמזינים ב-App Store Connect

כל הטקסטים כאן נבדקו מול מגבלות האורך של Apple. מעתיקים כמו שהם.

## פרטי האפליקציה (App Information)

| שדה | ערך |
|---|---|
| Name (עד 30) | `מגירה: פתקים, משימות וחלומות` |
| Subtitle (עד 30) | `יומן אישי פרטי ומוצפן` |
| Primary language | Hebrew |
| Bundle ID | ה-Bundle ID שבחרת ב-`npm run configure` |
| SKU | `megira-ios-001` |
| Primary category | Productivity |
| Secondary category | Lifestyle |
| Content rights | לא מכיל תוכן של צד שלישי |
| Age rating | ‏4+ (לענות "None" על כל השאלות) |

## גרסה 1.0

**Promotional Text (עד 170)**
```
כל מה שבראש שלך במקום אחד נעול: פתקים, משימות, רעיונות ויומן חלומות, יחד עם המייל והיומן. בלי שרת ובלי מעקב.
```

**Keywords (עד 100)**
```
פתקים,משימות,רעיונות,חלומות,יומן,יומן חלומות,פרטיות,הצפנה,מתכנן,to do,רשימות,תזכורות,Gmail,לוח שנה
```

**Description**
```
מגירה היא המקום הפרטי שלך לכל מה שעובר בראש: פתקים, משימות, רעיונות ויומן חלומות, יחד עם המיילים והיומן שלך. הכול מוצפן במכשיר בסיסמה שרק את/ה יודע/ת.

היום שלך במבט אחד
• האירועים של היום עם השעות, מסודרים מהבוקר עד הערב
• המשימות שדורשות תשומת לב: באיחור, להיום, חשובות
• המיילים האחרונים, והפיכת מייל למשימה בנגיעה
• תזכורת לרשום את החלום מהלילה, לפני שהוא נעלם

ארבעה סוגי רישום
• פתקים: עם תגיות, הצמדה וצבע
• משימות: תאריך יעד, עדיפות וקבוצות לפי זמן. כותבים "מחר" או "היום" והתאריך נקבע לבד
• רעיונות: לוח משלושה שלבים, מניצוץ ועד צעד ראשון
• יומן חלומות: תחושה, חלום צלול, נושאים שחוזרים ורצף ימים

כל המקורות במקום אחד
• Gmail ויומן Google, בהרשאת קריאה בלבד
• אינסטגרם: פוסטים ששמרת והפוסטים שלך, מקובץ הייצוא של אינסטגרם
• יומן Apple, Outlook וכל יומן אחר, מקובץ ICS
• Google Keep, קובצי טקסט ו-Markdown

פרטיות מלאה, באמת
• אין לנו שרת. המידע שלך לא יוצא מהמכשיר
• הצפנת AES-256 בסיסמה שלך. גם אנחנו לא יכולים לקרוא אותו
• בלי פרסומות, בלי מעקב, בלי אנליטיקס
• נעילה אוטומטית, גיבוי מוצפן ומחיקה מלאה בנגיעה
• אפשר להשתמש גם בלי חשבון בכלל

התחברות עם Apple או Google, או בלי חשבון.
```

**Support URL**: כתובת שבה אפשר ליצור איתך קשר (אפשר את דף הפרטיות, או עמוד פשוט עם כתובת מייל).
**Marketing URL**: אופציונלי.
**Privacy Policy URL**: הכתובת הציבורית של `privacy.html` (ראו IOS.md, שלב 6).
**Copyright**: `2026 <השם שלך>`

## צילומי מסך

בתיקייה `store/screenshots/`: שישה צילומים בגודל 1320×2868, הגודל של iPhone בגודל 6.9 אינץ'. Apple מקטינה אותם בעצמה לשאר הגדלים. סדר מומלץ: היום, משימות, חלומות, רעיונות, פרטיות, כניסה.

האפליקציה מוגדרת ל-iPhone בלבד, ולכן לא צריך צילומי iPad.

## App Privacy (תווית הפרטיות)

- **Data Collection**: לבחור **"No, we do not collect data from this app"**.
- הנימוק: Apple מגדירה "איסוף" כמידע שיוצא מהמכשיר ונשמר אצל המפתח או אצל צד שלישי לאורך זמן. במגירה הכול נשאר במכשיר. בקשות ל-Google נשלחות מהמכשיר ישירות לחשבון של המשתמש, והתשובות נשמרות רק במכשיר.

תוצאה בחנות: **Data Not Collected**.

## Export Compliance (הצפנה)

ב-Info.plist כבר מוגדר `ITSAppUsesNonExemptEncryption = NO`, כך ש-App Store Connect לא ישאל. הנימוק: האפליקציה משתמשת רק בהצפנה של מערכת ההפעלה (Web Crypto ב-WKWebView) כדי להגן על המידע של המשתמש עצמו. זה פטור לפי סעיף 5D992 / Note 4 של תקנות היצוא האמריקאיות.

## App Review Information

**Sign-in required**: לא. המבקר יכול להשתמש בכל האפליקציה בלי חשבון.

**Notes** (להעתיק באנגלית):
```
Megira is a private, local-first personal notebook (notes, tasks, ideas, dream journal). There is no backend: all data is encrypted on device with AES-256-GCM using a key derived from a passphrase the user chooses.

How to review without any account:
1. Tap "בלי חשבון, רק במכשיר הזה" (third button: "No account, this device only").
2. Choose any passphrase of 8+ characters (e.g. "review-2026"), enter it twice, keep "start with sample content" checked, and tap the blue button.
3. The app opens with sample notes, tasks, ideas, dreams and calendar events. All features are available.

Sign in with Apple and Sign in with Google are both offered; they only select the local encrypted vault. Gmail and Google Calendar connections are optional, read-only (gmail.readonly, calendar.readonly), and go directly from the device to Google. Nothing is sent to us.

Instagram, Google Keep and ICS imports read files the user picks from the Files app. Account/data deletion: Privacy tab -> "מחיקת כל המגירה" (Delete everything).
```
