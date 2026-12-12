# העלאת מגירה ל-App Store

## המסלול הקצר (בלי Mac)

| # | מי | מה |
|---|---|---|
| 1 | את/ה | developer.apple.com: להעתיק את ה-Team ID ולרשום Bundle ID עם Sign in with Apple (שלב 1) |
| 2 | את/ה | App Store Connect: ליצור את האפליקציה (שלב 4), וליצור מפתח API עם הרשאת Admin (שלב 5א) |
| 3 | את/ה | GitHub: מאגר עם הפרויקט, שלושה סודות (`ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`), ו-Settings ← Pages ← Source: GitHub Actions |
| 4 | Claude או את/ה | `npm run configure -- --bundle-id … --team-id …`, ואז commit ו-push |
| 5 | כפתור | Actions ← **iOS → TestFlight** ← Run (בונה וחותם על Mac של GitHub ומעלה ל-Apple) |
| 6 | את/ה | App Store Connect ← App Privacy: **Data Not Collected**. ← Age Rating: לענות "None"/"No" על הכול. פרטי איש קשר לבודק (שם, טלפון, מייל) |
| 7 | כפתור | Actions ← **App Store → דף חנות והגשה** ← mode: `submit` (מעלה טקסטים, צילומי מסך וכתובת פרטיות, ומגיש לבדיקה) |

תהליך ה-Pages מפרסם אוטומטית את `www` (כולל `privacy.html`) בכתובת `https://<user>.github.io/<repo>/`. אם המאגר פרטי והתוכנית של GitHub לא כוללת Pages למאגרים פרטיים, פרסמו את `www` ב-Netlify או ב-Cloudflare Pages (שלב 6), והגדירו משתנה מאגר `SITE_URL` עם הכתובת.

שלבים 1, 2 ו-6 אפשריים רק בחשבון שלך: Apple לא מאפשרת ליצור אפליקציה חדשה או לענות על שאלון הפרטיות דרך ה-API.

---

## הפירוט המלא

הפרויקט מוכן להגשה. מה שנשאר אלה שלבים שדורשים את החשבונות שלך: Apple, ‏Google ו-GitHub (או Mac). כל שלב כאן הוא פעולה אחת.

## מה כבר מוכן בפרויקט

- פרויקט Xcode (Capacitor 9, ‏Swift Package Manager, ‏iOS 17.5 ומעלה, iPhone בלבד, תצוגה לאורך).
- התחברות טבעית: Sign in with Apple (כבר מופעל ב-entitlements) ו-Google Sign-In.
- `PrivacyInfo.xcprivacy`: בלי מעקב ובלי איסוף מידע, עם הצהרה על APIs רגישים.
- `ITSAppUsesNonExemptEncryption = NO`, אז אין שאלון הצפנה בכל העלאה.
- שם תצוגה בעברית, אייקון 1024×1024 בלי שקיפות, ומסך פתיחה.
- גיבוי שנשמר דרך גיליון השיתוף של iOS (Files, ‏iCloud Drive), תמיכה ב-notch וב-Dynamic Island.
- דף מדיניות פרטיות: `www/privacy.html`.
- כל הטקסטים לחנות ושישה צילומי מסך: `store/`.
- תהליך בנייה והעלאה אוטומטי ל-TestFlight: `.github/workflows/ios-testflight.yml`.
- תהליך שמעלה את דף החנות ומגיש לבדיקה (fastlane): `.github/workflows/app-store.yml`, עם הטקסטים ב-`fastlane/metadata/he` וצילומי המסך ב-`fastlane/screenshots/he`.
- פרסום גרסת הווב ומדיניות הפרטיות ב-GitHub Pages: `.github/workflows/pages.yml`.

---

## שלב 1: Bundle ID ו-Team ID

1. ב-[developer.apple.com/account](https://developer.apple.com/account) ← Membership details: העתיקו את ה-**Team ID** (עשרה תווים).
2. בחרו Bundle ID משלכם, למשל `com.yourname.megira`. אי אפשר לשנות אותו אחרי ההגשה.
3. Certificates, Identifiers & Profiles ← Identifiers ← **+** ← App IDs ← App:
   - Bundle ID: ‏Explicit, הערך שבחרתם.
   - Capabilities: סמנו **Sign in with Apple**.
   - Register.

## שלב 2: Google (אפשר לדלג אם רוצים רק Apple ו"בלי חשבון")

1. [Google Cloud Console](https://console.cloud.google.com/) ← פרויקט חדש (או אותו פרויקט של גרסת הווב).
2. APIs & Services ← Library: הפעילו **Gmail API** ו-**Google Calendar API**.
3. OAuth consent screen: שם האפליקציה, הלוגו (`resources/icon-1024.png`), כתובת מדיניות הפרטיות (שלב 6) ו-scopes: `email`, `profile`, `openid`, `gmail.readonly`, `calendar.readonly`.
4. Credentials ← Create credentials ← OAuth client ID ← **iOS** ← Bundle ID שלכם ← Create. העתיקו את ה-Client ID (מסתיים ב-`.apps.googleusercontent.com`).

### חשוב: אימות של Google לפני הפצה לציבור

| הרשאה | סיווג אצל Google | מה נדרש לפרסום ציבורי |
|---|---|---|
| התחברות (`email`, `profile`) | רגילה | כלום |
| `calendar.readonly` | Sensitive | אימות אפליקציה (כמה ימים עד שבועות) |
| `gmail.readonly` | Restricted | אימות + בדיקת אבטחה שנתית (CASA) של גוף חיצוני |

עד שהאימות מסתיים, אפליקציה שמבקשת הרשאה רגישה מציגה מסך "Google hasn't verified this app", ומוגבלת ל-100 משתמשים. לכן:

- **גרסה 1.1 (מצב נוכחי):** התחברות Google פתוחה לכולם. מסך ההסכמה ב-`megira-517520` במצב In production, עם הרשאות זיהוי בלבד ובלי לוגו, ולכן לא נדרש אימות. היומן ו-Gmail כבויים: `features: { gmail: false, calendar: false }`.
- **כדי להחזיר את היומן:** מגישים ל-Google בקשת אימות (הפירוט למטה). אחרי האישור מחזירים `calendar: true` ומגישים עדכון ל-Apple.

### בקשת אימות ליומן Google

1. **דומיין:** ב-Google Search Console מאמתים בעלות על `davidhershkowitz12-hash.github.io` (הדומיין המורשה במסך ההסכמה). אתר של פרויקט ב-GitHub Pages לא מאפשר קובץ בשורש הדומיין, ולכן כנראה צריך מאגר אתר אישי `davidhershkowitz12-hash.github.io` עם קובץ האימות של Google.
2. **הרשאה צרה יותר:** האפליקציה קוראת רק אירועים מהיומן הראשי (`sync.js`). לפני ההגשה כדאי לעבור מ-`calendar.readonly` ל-`calendar.events.readonly` (ב-`auth.js` וב-`privacy.html`), כי Google מבקשים את ההרשאה המצומצמת ביותר.
3. **Data Access:** להוסיף שוב את ההרשאה ב-Google Auth Platform, ואז Verification Center ← Prepare for verification.
4. **סרטון הדגמה ביוטיוב (לא רשום, באנגלית או עם כתוביות באנגלית):** פתיחת האפליקציה ← מקורות ← "חיבור וסנכרון" בכרטיס יומן Google ← מסך ההסכמה של Google עם שם האפליקציה וההרשאה ← האירועים שמופיעים במסך "יומן" ובמסך "היום". רצוי שבשורת הכתובת של מסך ההסכמה ייראה מזהה הלקוח.
5. **הסבר לשימוש בהרשאה (להדביק בטופס):**

> Megira is a private, local-first notebook for iOS. Only when the user taps "Connect and sync" (חיבור וסנכרון) on the Google Calendar card in the Sources screen, the app reads events from the user's primary calendar (from yesterday to 30 days ahead) and shows them in the app's Calendar and Today screens, next to the user's notes and tasks. Requests go directly from the device to the Google Calendar API. Events are stored only on the device, encrypted with AES-256-GCM using a key derived from the user's passphrase. Megira has no server: no Google user data is sent to the developer or any third party, used for advertising, or used to train AI models. The app never creates or changes calendar data, so it requests read-only access only. Use of the data complies with the Google API Services User Data Policy, including the Limited Use requirements.

## שלב 3: הגדרת הפרויקט

```bash
npm install
npm run configure -- --bundle-id com.yourname.megira --team-id ABCDE12345 --google-ios-client-id 1234-abc.apps.googleusercontent.com
npm run sync
```

בלי Google משמיטים את `--google-ios-client-id`. כפתור Google יציג אז הודעה שהחיבור לא הוגדר, וכפתורי Apple ו"בלי חשבון" יעבדו כרגיל. דרוש Node 24 ומעלה.

## שלב 4: יצירת האפליקציה ב-App Store Connect

[appstoreconnect.apple.com](https://appstoreconnect.apple.com) ← Apps ← **+** ← New App:
- Platform: ‏iOS
- Name: `מגירה: פתקים, משימות וחלומות`
- Primary language: ‏Hebrew
- Bundle ID: זה משלב 1
- SKU: `megira-ios-001`

## שלב 5: בנייה והעלאה (אחת משתי הדרכים)

### דרך א': בלי Mac, דרך GitHub Actions

1. App Store Connect ← Users and Access ← Integrations ← App Store Connect API ← Team Keys ← **+**. ‏Access: **Admin** (נדרש כדי ש-Xcode ייצור לבד את תעודות החתימה). הורידו את קובץ ה-`.p8` (אפשר להוריד רק פעם אחת) והעתיקו את ה-Key ID ואת ה-Issuer ID.
2. דחפו את הפרויקט למאגר פרטי ב-GitHub.
3. במאגר: Settings ← Secrets and variables ← Actions ← New repository secret, שלושה סודות:
   - `ASC_KEY_ID`
   - `ASC_ISSUER_ID`
   - `ASC_KEY_P8`: כל התוכן של קובץ ה-`.p8`
4. Actions ← **iOS → TestFlight** ← Run workflow. אחרי כ-15 דקות הבנייה מופיעה ב-App Store Connect ← TestFlight (העיבוד אצל Apple לוקח עוד 5 עד 30 דקות). מספר הבנייה עולה לבד בכל הרצה.

### דרך ב': עם Mac ו-Xcode 26

```bash
npm run open
```

ב-Xcode: בחרו את היעד **Any iOS Device (arm64)** ← Product ← **Archive** ← Distribute App ← App Store Connect ← Upload. בכל העלאה חוזרת צריך להעלות את Build (‏CURRENT_PROJECT_VERSION) ב-1.

## שלב 6: כתובת ציבורית למדיניות הפרטיות

Apple ו-Google דורשות כתובת ציבורית. הדרך הפשוטה: [Cloudflare Pages](https://pages.cloudflare.com) או [Netlify Drop](https://app.netlify.com/drop) ← גוררים את התיקייה `www`. מקבלים כתובת כמו `https://megira.pages.dev`, והמדיניות תהיה ב-`https://megira.pages.dev/privacy.html`. זה גם מפרסם את גרסת הווב של האפליקציה.

כדאי לערוך קודם ב-`www/privacy.html` את שורת "יצירת קשר" ולהוסיף כתובת מייל.

## שלב 7: מילוי דף החנות והגשה

כל הטקסטים ב-`store/app-store-connect.md`:
1. App Information: קטגוריות, דירוג גיל 4+, ‏Privacy Policy URL.
2. App Privacy ← **Data Not Collected**.
3. גרסה 1.0: תיאור, מילות מפתח, טקסט קידום, צילומי מסך מ-`store/screenshots/` (‏iPhone 6.9").
4. Build: בוחרים את הבנייה שהועלתה.
5. App Review Information: מעתיקים את ה-Notes (באנגלית). לא נדרש חשבון הדגמה.
6. **Add for Review** ← **Submit**.

בדיקה של Apple לוקחת בדרך כלל 24 עד 48 שעות.

## לפני ההגשה: בדיקה ב-TestFlight

מתקינים את TestFlight באייפון ובודקים:
- כניסה "בלי חשבון", יצירת סיסמה ותוכן לדוגמה.
- Sign in with Apple.
- Google (אם הוגדר): התחברות וסנכרון יומן.
- ייבוא קובץ ICS מאפליקציית Files.
- גיבוי ← חלון שיתוף ← שמירה ב-Files.
- נעילה ופתיחה מחדש.

## סיבות דחייה נפוצות ומה כבר טופל

| הנחיה | מצב |
|---|---|
| ‏4.8: אם יש התחברות עם Google, חובה להציע גם Sign in with Apple | ✓ קיים |
| ‏5.1.1: לא לחייב חשבון לפיצ'רים שלא צריכים אותו | ✓ מצב "בלי חשבון" |
| ‏5.1.1(v): מחיקת חשבון ומידע מתוך האפליקציה | ✓ פרטיות ← מחיקת כל המגירה |
| ‏2.1: הבודק צריך גישה לכל הפיצ'רים | ✓ תוכן לדוגמה, הוראות ב-Review Notes |
| ‏4.2: אפליקציה שהיא רק אתר עטוף | ✓ אחסון מוצפן במכשיר, התחברות טבעית, גיליון שיתוף, עבודה בלי רשת |
| Privacy manifest | ✓ `PrivacyInfo.xcprivacy` |
