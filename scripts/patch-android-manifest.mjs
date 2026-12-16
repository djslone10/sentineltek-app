import fs from 'fs';
import path from 'path';

const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.log('[patch-android-manifest] AndroidManifest.xml introuvable, étape ignorée.');
  process.exit(0);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.NFC" />',
  '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
  '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
  '<uses-permission android:name="android.permission.CAMERA" />',
  '<uses-feature android:name="android.hardware.nfc" android:required="false" />',
  '<uses-feature android:name="android.hardware.location.gps" android:required="false" />',
];

for (const perm of permissions) {
  const matchAttr = perm.match(/android:name="([^"]+)"/)?.[1];
  if (matchAttr && !xml.includes(matchAttr)) {
    xml = xml.replace('<application', `    ${perm}\n\n    <application`);
  }
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('[patch-android-manifest] Permissions NFC, GPS et Caméra injectées avec succès.');
