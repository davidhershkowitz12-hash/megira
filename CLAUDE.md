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
- בנייה 5 עלתה ל-App Store Connect (run 48756970627) ועברה עיבוד.
- מחיר: חינם. זמינות: 174 מדינות, כל המדינות חוץ מסין היבשתית (שם נדרשים Security Assessment ורישום ICP).
- הצהרת DSA לאיחוד האירופי: "לא סוחר" (נבחר ב-12 בדצמבר). אם האפליקציה תתחיל לגבות כסף או להציג פרסומות, צריך לשנות ל"סוחר" תחת Business.
- **גרסה 1.0 (בנייה 5) הוגשה לבדיקה ב-11 בדצמבר 2026, והסטטוס Waiting for Review.** ‏`app-store.yml mode=submit` נכשל רק כי לא היה מחיר, וההגשה הושלמה ידנית ב-App Store Connect.

הערות טכניות:
- ה-Mac עם ARM ב-GitHub לא הוקצה ארבע פעמים ברצף, ולכן `ios-testflight.yml` רץ על `macos-15-intel` ו-`app-store.yml` על `ubuntu-latest` (fastlane deliver לא צריך Mac).
- אין מכשיר רשום בחשבון, ולכן אין פרופיל פיתוח. הארכיון נחתם חתימה מקומית זמנית (`CODE_SIGN_IDENTITY=-`), וה-Export חותם לחנות דרך החתימה בענן. שלב בתהליך בודק שהרשאת Sign in with Apple נשמרה.
- ‏`gh` מותקן ב-`C:\Program Files\GitHub CLI\gh.exe` ומחובר. שכפול ב-Windows צריך `git -c core.longpaths=true clone …`.
- מאפריל 2027 צריך לבנות עם iOS 27 SDK ‏(Xcode 27).

נשאר:
1. לחכות לתשובת Apple (עד 48 שעות, מגיע במייל). אם יש דחייה: לקרוא את ההודעה ב-App Review, לתקן, לבנות שוב ולהגיש.
2. אחרי אישור: לשחרר ידנית ב-App Store Connect (הגרסה מוגדרת "Manually release").
3. בהמשך: מזהה iOS של Google ← `npm run configure -- --google-ios-client-id …`. ‏Gmail דורש אימות של Google (‏CASA) לפני שפותחים אותו לציבור, ראו IOS.md.

## גרסה 1.1 (ענף version-1.1, 12 בדצמבר 2026)

- **גרסה 1.0 אושרה ושוחררה לחנות ב-12 בדצמבר 2026** (174 מדינות).
- בנייה 8 של 1.1 (בלי Google) ובנייה 9 (עם Google) הועלו לטסטפלייט, קבוצה "צוות".

- נוסף: משפט יומי, עיצוב אישי, Face ID וביטול נעילה, מזג אוויר (WeatherKit), כספים (ייבוא Excel/CSV/JSON/HTML וסיווג), התחברות Google ויומן Google לקריאה.
- WeatherKit מופעל ב-App ID ‏(Capabilities ו-App Services). גרסת iOS מינימלית 17.5.
- פרויקט Google Cloud: `megira-517520`. מסך ההסכמה במצב In production (13 בדצמבר), עם הרשאות זיהוי בלבד, ולכן בלי אימות. בגרסה שמוגשת Gmail והיומן כבויים (`features: { gmail: false, calendar: false }`). המשתמש בחר בזה ("דרך א'"): להגיש 1.1 בלי היומן ולהחזיר אותו אחרי אימות של Google. השלבים ב-IOS.md.
- המשתמש בדק את בנייה 10 וביקש יומן. נוסף "יומן האייפון" (EventKit, `www/js/devicecal.js` ותוסף DeviceCalendar ב-`CapacitorView.swift`): קורא כל יומן שמחובר באייפון, כולל Google, בלי אימות של Google, ומסתנכרן לבד בפתיחה ובחזרה לאפליקציה (לכל היותר כל 10 דקות). בנייה 11 (run 49045024437) היא הבנייה להגשה.
- מדיניות הפרטיות באתר מתפרסמת רק מ-`main`. לפני הגשת 1.1 צריך למזג את `version-1.1` ל-`main` (באישור המשתמש), אחרת האתר לא יכלול את מזג האוויר, הכספים ויומן האייפון.
- נשאר: אימות של Google ל-`calendar.readonly` (סרטון הדגמה ואימות דומיין) לפני הפצה לציבור; כספים חלק ב (צילומי מסך ו-PDF); הגשת 1.1 רק אחרי ש-1.0 אושרה ובאישור המשתמש.
- היומנים של כל שלב ב-`.superpowers/sdd/` (לא במאגר).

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
