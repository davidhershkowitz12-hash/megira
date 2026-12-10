# מגירה: הנחיות לסשן הבא

"מגירה" היא אפליקציה אישית בעברית לפתקים, משימות, רעיונות ויומן חלומות. היא בנויה local-first: כל המידע מוצפן במכשיר (AES-256-GCM, מפתח מסיסמה), ואין שרת. יש גרסת ווב (`www/`) ואפליקציית iOS ב-Capacitor 9 (`ios/`).

המטרה כרגע: להעלות את האפליקציה ל-App Store. הפרטים המלאים ב-`IOS.md`.

## איפה עצרנו (11 בדצמבר 2026)

הושלם:
- המאגר הציבורי `davidhershkowitz12-hash/megira`, ענף `main`.
- GitHub Pages פעיל: https://davidhershkowitz12-hash.github.io/megira/ (מדיניות הפרטיות ב-`/privacy.html`).
- הפרויקט מוגדר: Bundle ID `hershkowitz.megira.com`, ‏Team ID `X79SZ985YT`, גרסה 1.0. ‏Google כבוי (`googleIosClientId` ריק), כלומר רק Sign in with Apple ומצב "בלי חשבון".
- האפליקציה נוצרה ב-App Store Connect.
- סודות GitHub מוגדרים: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (מפתח API עם הרשאת Admin).
- הבנייה הראשונה הופעלה: workflow `ios-testflight.yml`, ‏run 48663030626.

נשאר:
1. לבדוק שהבנייה הצליחה ושהגרסה הופיעה ב-TestFlight. אם נכשלה, לקרוא את הלוג (`gh run view <id> --log-failed`), לתקן ולהריץ שוב.
2. המשתמש ממלא ב-App Store Connect: ‏App Privacy (Data Not Collected + כתובת פרטיות), קטגוריות, דירוג גיל 4+, ופרטי איש קשר לבודק.
3. להריץ `app-store.yml` עם `mode=metadata`, ולבדוק שהטקסטים וצילומי המסך עלו.
4. להריץ `app-store.yml` עם `mode=submit` (הגשה לבדיקה).
5. בהמשך: מזהה iOS של Google ← `npm run configure -- --google-ios-client-id …`. ‏Gmail דורש אימות של Google (‏CASA) לפני שפותחים אותו לציבור, ראו IOS.md.

## פקודות

```bash
npm install                 # Node 24 ומעלה
npm run web                 # גרסת ווב ב-http://localhost:8080
npm run sync                # העתקת www לפרויקט iOS
npm run configure -- --bundle-id hershkowitz.megira.com --team-id X79SZ985YT [--google-ios-client-id …]
gh workflow run ios-testflight.yml -f version=1.0
gh workflow run app-store.yml -f mode=metadata -f version=1.0
gh run list --limit 5
```

## כללים לעבודה בפרויקט

- לענות למשתמש בעברית. להתקדם בלי לבקש אישור על כל צעד. לעצור רק בשביל סיסמאות, קודים וחשבונות שרק הוא יכול לגשת אליהם.
- לא לבקש בצ'אט סודות (קובץ `.p8`, סיסמאות, טוקנים). המשתמש מדביק אותם ישירות ב-GitHub.
- לשמור על העיקרון שאין שרת וכל המידע מוצפן במכשיר. אין להוסיף אנליטיקס, פונטים חיצוניים או קריאות לשרתים מלבד Google ו-Apple (ה-CSP ב-`www/index.html` אוכף זאת).
- אחרי כל שינוי ב-`www/` להריץ `npm run sync` לפני commit.
