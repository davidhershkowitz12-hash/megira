#!/usr/bin/env node
// הגדרה חד-פעמית של האפליקציה לחשבון ה-Apple שלך.
// שימוש:
//   npm run configure -- --bundle-id com.yourname.megira --team-id ABCDE12345 [--google-ios-client-id 1234-abc.apps.googleusercontent.com] [--version 1.0]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? [...a, [v.slice(2), arr[i + 1]]] : a), []));
const bundle = args['bundle-id'];
const team = args['team-id'];
const gid = args['google-ios-client-id'] || '';
const version = args.version;

const fail = m => { console.error('✗ ' + m); process.exit(1); };
if (!bundle || !/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(bundle)) fail('חסר --bundle-id תקין, למשל com.yourname.megira');
if (!team || !/^[A-Z0-9]{10}$/.test(team)) fail('חסר --team-id תקין (10 תווים, ב-developer.apple.com → Membership details)');
if (gid && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(gid)) fail('--google-ios-client-id צריך להסתיים ב-.apps.googleusercontent.com');
const reversed = gid ? 'com.googleusercontent.apps.' + gid.replace('.apps.googleusercontent.com', '') : 'megira-google-disabled';

const edit = (rel, fn) => { const p = join(root, rel); writeFileSync(p, fn(readFileSync(p, 'utf8'))); console.log('✓ ' + rel); };

edit('ios/App/App.xcodeproj/project.pbxproj', s => {
  s = s.replace(/PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g, `PRODUCT_BUNDLE_IDENTIFIER = ${bundle};`)
    .replace(/DEVELOPMENT_TEAM = [^;]+;/g, `DEVELOPMENT_TEAM = ${team};`)
    .replace(/GOOGLE_REVERSED_CLIENT_ID = [^;]+;/g, `GOOGLE_REVERSED_CLIENT_ID = ${reversed};`);
  if (version) s = s.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`);
  return s;
});
edit('ios/ExportOptions.plist', s => s.replace(/(<key>teamID<\/key>\s*<string>)[^<]*(<\/string>)/, `$1${team}$2`));
edit('capacitor.config.json', s => { const c = JSON.parse(s); c.appId = bundle; return JSON.stringify(c, null, 2) + '\n'; });
edit('www/js/config.js', s => s.replace(/googleIosClientId: '[^']*'/, `googleIosClientId: '${gid}'`));

console.log(`\nמוכן. Bundle ID: ${bundle} · Team: ${team} · Google: ${gid ? 'מופעל' : 'כבוי (רק Apple ו"בלי חשבון")'}`);
console.log('השלב הבא: npm run sync');
