# Building the iPixel Android APK

This app implements the exact Bluetooth LE protocol from [SuperIlu/iPixel-CLI](https://github.com/SuperIlu/iPixel-CLI) using Capacitor + `@capacitor-community/bluetooth-le`, with automatic fallback to Web Bluetooth in Chrome/Edge and an interactive simulator preview.

## Option 1: Build Automatically with GitHub Actions (Recommended)

1. Push this repository to GitHub.
2. Open the **Actions** tab and select **Build Android APK**.
3. The workflow runs automatically on every push to `main`/`master` or manually via **Run workflow**.
4. Download the **iPixel-Controller-APK** artifact containing `iPixel-Controller-debug.apk`.
5. Transfer and install `iPixel-Controller-debug.apk` on your Android phone (enable "Install unknown apps" when prompted).

To publish a signed release APK on version tags (`v1.0.0`, etc.), add these repository secrets:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `KEY_ALIAS`
- `KEY_PASSWORD`

## Option 2: Build Locally

Requirements: Node.js 22+, Java 21, and Android SDK (`ANDROID_HOME`).

```bash
npm install
npm test
npm run build
npm run android:init   # first time only
npm run android:sync
npm run android:apk
```

The installable APK is written to:
`android/app/build/outputs/apk/debug/app-debug.apk`

## Bluetooth Protocol Details

- Write Characteristic (TX): `0000fa02-0000-1000-8000-00805f9b34fb`
- Notify Characteristic (RX): `0000fa03-0000-1000-8000-00805f9b34fb`
- Supports: power, brightness, rotation, clock mode, time sync, timer, scoreboard, rhythm modes, direct pixel fun mode, text animations (with inline `[#rrggbb]...[/]` tags), PNG/GIF images (12 KB multi-window transport with CRC32 and ACK handling), slot management, and ROM clear.
