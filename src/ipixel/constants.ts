/**
 * iPixel Color LED Matrix BLE protocol constants.
 * Matched verbatim to SuperIlu/iPixel-CLI (pypixelcolor).
 */

export const IPIXEL_SERVICE_UUID = '000000fa-0000-1000-8000-00805f9b34fb';
export const IPIXEL_WRITE_UUID = '0000fa02-0000-1000-8000-00805f9b34fb';
export const IPIXEL_NOTIFY_UUID = '0000fa03-0000-1000-8000-00805f9b34fb';

export const DEFAULT_CHUNK_SIZE = 244;
export const FALLBACK_CHUNK_SIZE = 20;
export const DEFAULT_WINDOW_SIZE = 12 * 1024;
export const DEFAULT_ACK_TIMEOUT_MS = 8000;

export const DEVICE_TYPE_MAP: Record<number, number> = {
  128: 0,  // 64x64
  129: 2,  // 32x32
  130: 4,  // 32x16
  131: 3,  // 64x16
  132: 1,  // 96x16
  133: 5,  // 64x20
  134: 6,  // 128x32
  135: 7,  // 144x16
  136: 8,  // 192x16
  137: 9,  // 48x24
  138: 10, // 64x32
  139: 11, // 96x32
  140: 12, // 128x32
  141: 13, // 96x32
  142: 14, // 160x32
  143: 15, // 192x32
  144: 16, // 256x32
  145: 17, // 320x32
  146: 18, // 384x32
  147: 19, // 448x32
};

export const LED_SIZE_MAP: Record<number, readonly [number, number]> = {
  0: [64, 64],
  1: [96, 16],
  2: [32, 32],
  3: [64, 16],
  4: [32, 16],
  5: [64, 20],
  6: [128, 32],
  7: [144, 16],
  8: [192, 16],
  9: [48, 24],
  10: [64, 32],
  11: [96, 32],
  12: [128, 32],
  13: [96, 32],
  14: [160, 32],
  15: [192, 32],
  16: [256, 32],
  17: [320, 32],
  18: [384, 32],
  19: [448, 32],
};

export interface MatrixPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  ledType: number;
}

export const COMMON_MATRIX_PRESETS: MatrixPreset[] = [
  { id: '32x16', label: '32×16', width: 32, height: 16, ledType: 4 },
  { id: '64x16', label: '64×16', width: 64, height: 16, ledType: 3 },
  { id: '64x20', label: '64×20', width: 64, height: 20, ledType: 5 },
  { id: '96x16', label: '96×16', width: 96, height: 16, ledType: 1 },
  { id: '32x32', label: '32×32', width: 32, height: 32, ledType: 2 },
  { id: '48x24', label: '48×24', width: 48, height: 24, ledType: 9 },
  { id: '64x32', label: '64×32', width: 64, height: 32, ledType: 10 },
  { id: '64x64', label: '64×64', width: 64, height: 64, ledType: 0 },
  { id: '96x32', label: '96×32', width: 96, height: 32, ledType: 11 },
  { id: '128x32', label: '128×32', width: 128, height: 32, ledType: 6 },
];

export enum TextAnimation {
  STATIC = 0,
  SCROLL_LEFT = 1,
  SCROLL_RIGHT = 2,
  SCROLL_UP = 3,
  SCROLL_DOWN = 4,
  BLINK = 5,
  FADE = 6,
  SNOWFLAKE = 7,
  LASER = 8,
}

export const TEXT_ANIMATION_OPTIONS: Array<{
  value: TextAnimation;
  label: string;
  only32x32?: boolean;
}> = [
  { value: TextAnimation.STATIC, label: 'Static' },
  { value: TextAnimation.SCROLL_LEFT, label: 'Scroll Left' },
  { value: TextAnimation.SCROLL_RIGHT, label: 'Scroll Right' },
  { value: TextAnimation.SCROLL_UP, label: 'Scroll Up', only32x32: true },
  { value: TextAnimation.SCROLL_DOWN, label: 'Scroll Down', only32x32: true },
  { value: TextAnimation.BLINK, label: 'Blink' },
  { value: TextAnimation.FADE, label: 'Fade' },
  { value: TextAnimation.SNOWFLAKE, label: 'Snowflake' },
  { value: TextAnimation.LASER, label: 'Laser' },
];

export enum TimerAction {
  STOP = 0,
  START = 1,
  PAUSE = 2,
}

export const CLOCK_STYLES = [
  { id: 0, label: 'Classic' },
  { id: 1, label: 'Minimal' },
  { id: 2, label: 'Digital' },
  { id: 3, label: 'Framed' },
  { id: 4, label: 'Tall' },
  { id: 5, label: 'Compact' },
  { id: 6, label: 'Warm' },
  { id: 7, label: 'Outline' },
  { id: 8, label: 'Stacked' },
];

export const RHYTHM_STYLES = [
  { id: 0, label: 'Bars' },
  { id: 1, label: 'Peaks' },
  { id: 2, label: 'Mirror' },
  { id: 3, label: 'Wave' },
  { id: 4, label: 'Blocks' },
];

export const ORIENTATION_OPTIONS = [
  { id: 0, label: '0°' },
  { id: 1, label: '90°' },
  { id: 2, label: '180°' },
  { id: 3, label: '270°' },
];

export const RAINBOW_MODES = [
  { id: 0, label: 'Solid Color' },
  { id: 1, label: 'Rainbow 1' },
  { id: 2, label: 'Rainbow 2' },
  { id: 3, label: 'Rainbow 3' },
  { id: 4, label: 'Rainbow 4' },
  { id: 5, label: 'Rainbow 5' },
  { id: 6, label: 'Rainbow 6' },
  { id: 7, label: 'Rainbow 7' },
  { id: 8, label: 'Rainbow 8' },
  { id: 9, label: 'Rainbow 9' },
];
