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
- בגרסה 1.0 Google מוסתר לגמרי באפליקציית iOS (פאנלי Gmail, יומן Google ו"דואר אחרון"), ואין לו אזכור בדף החנות ובצילומי המסך. הסיבה: כפתורים מושבתים הם עילה לדחייה (Guideline 2.1).
- ב-App Store Connect מולאו: ‏App Privacy ‏(Data Not Collected + כתובת פרטיות, פורסם), דירוג גיל 4+, קטגוריות Productivity/Lifestyle, ‏Content Rights (אין תוכן צד שלישי), פרטי איש קשר לבודק.
- `app-store.yml mode=metadata` רץ בהצלחה: טקסטים, הערות לבודק וחמישה צילומי מסך עלו.
- בנייה 5 עלתה ל-App Store Connect (run 48756970627) ונמצאת בעיבוד אצל Apple.

הערות טכניות:
- ה-Mac עם ARM ב-GitHub לא הוקצה ארבע פעמים ברצף, ולכן `ios-testflight.yml` רץ על `macos-15-intel` ו-`app-store.yml` על `ubuntu-latest` (fastlane deliver לא צריך Mac).
- אין מכשיר רשום בחשבון, ולכן אין פרופיל פיתוח. הארכיון נחתם חתימה מקומית זמנית (`CODE_SIGN_IDENTITY=-`), וה-Export חותם לחנות דרך החתימה בענן. שלב בתהליך בודק שהרשאת Sign in with Apple נשמרה.
- ‏`gh` מותקן ב-`C:\Program Files\GitHub CLI\gh.exe` ומחובר. שכפול ב-Windows צריך `git -c core.longpaths=true clone …`.
- מאפריל 2027 צריך לבנות עם iOS 27 SDK ‏(Xcode 27).

נשאר:
1. לחכות שבנייה 5 תסיים עיבוד ב-TestFlight.
2. להריץ `app-store.yml` עם `mode=submit` (הגשה לבדיקה), רק באישור מפורש של המשתמש.
3. אחרי אישור של Apple: לשחרר ידנית (ה-lane מגדיר `automatic_release: false`).
4. בהמשך: מזהה iOS של Google ← `npm run configure -- --google-ios-client-id …`. ‏Gmail דורש אימות של Google (‏CASA) לפני שפותחים אותו לציבור, ראו IOS.md.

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
