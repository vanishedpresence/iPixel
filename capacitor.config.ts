import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ipixel.controller',
  appName: 'iPixel',
  webDir: 'dist',
  backgroundColor: '#0d0f12',
  android: {
    backgroundColor: '#0d0f12',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    BluetoothLe: {
      displayStrings: {
        scanning: 'Scanning for iPixel LED boards...',
        cancel: 'Cancel',
        availableDevices: 'Available LED boards',
        noDeviceFound: 'No LED board found nearby',
      },
    },
  },
};

export default config;
