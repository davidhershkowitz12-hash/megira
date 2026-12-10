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

הטקסטים של הגרסה (Promotional Text, Keywords, Description) נמצאים ב-`fastlane/metadata/he/`, ו-`app-store.yml` מעלה אותם. בגרסה 1.0 אין בהם אזכור של Gmail או התחברות עם Google, כי Google כבוי באפליקציה.

**Support URL**: כתובת שבה אפשר ליצור איתך קשר (אפשר את דף הפרטיות, או עמוד פשוט עם כתובת מייל).
**Marketing URL**: אופציונלי.
**Privacy Policy URL**: הכתובת הציבורית של `privacy.html` (ראו IOS.md, שלב 6).
**Copyright**: `2026 <השם שלך>`

## צילומי מסך

בתיקייה `store/screenshots/`: חמישה צילומים בגודל 1320×2868, הגודל של iPhone בגודל 6.9 אינץ'. Apple מקטינה אותם בעצמה לשאר הגדלים. סדר מומלץ: היום, משימות, חלומות, רעיונות, פרטיות. צילום מסך הכניסה הוסר כי הופיע בו כפתור Google.

האפליקציה מוגדרת ל-iPhone בלבד, ולכן לא צריך צילומי iPad.

## App Privacy (תווית הפרטיות)

- **Data Collection**: לבחור **"No, we do not collect data from this app"**.
- הנימוק: Apple מגדירה "איסוף" כמידע שיוצא מהמכשיר ונשמר אצל המפתח או אצל צד שלישי לאורך זמן. במגירה הכול נשאר במכשיר. בקשות ל-Google נשלחות מהמכשיר ישירות לחשבון של המשתמש, והתשובות נשמרות רק במכשיר.

תוצאה בחנות: **Data Not Collected**.

## Export Compliance (הצפנה)

ב-Info.plist כבר מוגדר `ITSAppUsesNonExemptEncryption = NO`, כך ש-App Store Connect לא ישאל. הנימוק: האפליקציה משתמשת רק בהצפנה של מערכת ההפעלה (Web Crypto ב-WKWebView) כדי להגן על המידע של המשתמש עצמו. זה פטור לפי סעיף 5D992 / Note 4 של תקנות היצוא האמריקאיות.

## App Review Information

**Sign-in required**: לא. המבקר יכול להשתמש בכל האפליקציה בלי חשבון.

**Notes**: הטקסט ב-`fastlane/metadata/review_information/notes.txt` (באנגלית).
