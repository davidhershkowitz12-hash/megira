// הגדרות פריסה. מלאו את הערכים לפי README.md, או הריצו: npm run configure
// אלה מזהים ציבוריים (לא סודות): הם מזהים את האפליקציה מול Google ו-Apple.
export const CONFIG = {
  // ---- אתר ----
  // Google Cloud Console → Credentials → OAuth client ID (Web application)
  googleClientId: '',
  // Apple Developer → Identifiers → Services ID (למשל com.example.megira.web)
  appleClientId: '',
  // כתובת האתר בדיוק כפי שנרשמה אצל Apple (Return URL)
  appleRedirectUri: '',

  // ---- אפליקציית iOS ----
  // Google Cloud Console → Credentials → OAuth client ID (iOS), עם ה-Bundle ID של האפליקציה
  googleIosClientId: '1082624707371-499l77sv7mp9l9sqlmjd5730i5q8gcj1.apps.googleusercontent.com',

  // אילו חיבורי Google מוצגים. Gmail דורש אימות מיוחד של Google (CASA), והיומן דורש אימות של Google לפני הפצה לציבור (ראו IOS.md).
  features: { gmail: false, calendar: false }
};
