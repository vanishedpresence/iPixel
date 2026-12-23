/**
 * Idempotently configures AndroidManifest.xml with the Bluetooth LE permissions
 * required for Android 6–15+ devices to scan and connect to iPixel LED matrices.
 *
 * Run after `npx cap add android` and `npx cap sync android`.
 */

import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve(process.cwd(), 'android/app/src/main/AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error(`AndroidManifest.xml not found at ${manifestPath}. Run "npx cap add android" first.`);
  process.exit(1);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const permissionsBlock = `
    <!-- iPixel BLE Permissions (Android 6–15+) -->
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
    <uses-feature android:name="android.hardware.bluetooth_le" android:required="false" />
`;

if (!xml.includes('android.permission.BLUETOOTH_SCAN')) {
  const closingIdx = xml.lastIndexOf('</manifest>');
  if (closingIdx === -1) {
    console.error('Could not find </manifest> closing tag in AndroidManifest.xml');
    process.exit(1);
  }
  xml = `${xml.slice(0, closingIdx)}${permissionsBlock}\n${xml.slice(closingIdx)}`;
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Patched AndroidManifest.xml with iPixel BLE permissions.');
} else {
  console.log('AndroidManifest.xml already contains BLE permissions.');
}

// Keep APK startup window dark to avoid white flash
const stylesPath = path.resolve(process.cwd(), 'android/app/src/main/res/values/styles.xml');
if (fs.existsSync(stylesPath)) {
  let styles = fs.readFileSync(stylesPath, 'utf8');
  if (!styles.includes('android:windowBackground')) {
    styles = styles.replace(
      /(<style name="AppTheme\.NoActionBar"[^>]*>)/,
      `$1\n        <item name="android:windowBackground">#0d0f12</item>\n        <item name="android:statusBarColor">#0d0f12</item>\n        <item name="android:navigationBarColor">#0d0f12</item>`
    );
    fs.writeFileSync(stylesPath, styles, 'utf8');
    console.log('Updated styles.xml with dark launch theme.');
  }
}
