import fs from 'node:fs';

const pkgPath = 'com/venice/lightwars';

const mf = 'android/app/src/main/AndroidManifest.xml';
let x = fs.readFileSync(mf, 'utf8');
if (!x.includes('android.permission.CAMERA')) {
  x = x.replace(
    '<application',
    '    <uses-permission android:name="android.permission.CAMERA" />\n' +
    '    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n' +
    '    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n' +
    '    <uses-permission android:name="android.permission.VIBRATE" />\n' +
    '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n\n' +
    '    <application'
  );
}
fs.writeFileSync(mf, x);

const ma = `android/app/src/main/java/${pkgPath}/MainActivity.java`;
let j = fs.readFileSync(ma, 'utf8');
if (!j.includes('ActivityCompat')) {
  j = j.replace(
    'import android.os.Bundle;',
    'import android.os.Bundle;\nimport android.Manifest;\nimport androidx.core.app.ActivityCompat;'
  );
  j = j.replace(/super\.onCreate\(([^)]*)\);/, (m) =>
    `${m}\n        ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.CAMERA, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 101);`
  );
}
fs.writeFileSync(ma, j);

console.log('android patched');
