/**
 * Offline glyph bitmap encoder (matches iPixel-CLI `encode_char_img` + `char_to_hex`).
 * Works both in browser/Android WebView (Canvas 2D) and headless Node tests (5x7 fallback font).
 */

import { parseHexColor } from './crc32';
import {
  buildTextSendPlanFromGlyphs,
  getCharHeightFromDevice,
  parseColoredText,
  type SendPlan,
} from './protocol';
import type { TextAnimation } from './constants';

// Compact 5x7 uppercase/symbol fallback bitmap font for pure Node/headless testing
const FALLBACK_5X7: Record<string, string[]> = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00010', '00100', '00100', '00000', '00100'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};

/**
 * Pack a binary pixel matrix (row-major, 1 = on) into iPixel big-endian line bytes
 * (before `reverseBitsOrderBytes`). Matches `encode_char_img` in iPixel-CLI.
 */
export function packCharBitmap(
  width: number,
  height: number,
  getPixel: (x: number, y: number) => boolean
): Uint8Array {
  const bytesPerLine = width <= 8 ? 1 : width <= 16 ? 2 : width <= 24 ? 3 : 4;
  const out = new Uint8Array(height * bytesPerLine);

  for (let y = 0; y < height; y++) {
    let hi = 0;
    let lo = 0;
    for (let x = 0; x < width; x++) {
      if (getPixel(x, y)) {
        if (x < 16) hi |= 1 << (15 - x);
        else lo |= 1 << (31 - x);
      }
    }
    const offset = y * bytesPerLine;
    if (bytesPerLine === 1) {
      out[offset] = (hi >>> 8) & 0xff;
    } else if (bytesPerLine === 2) {
      out[offset] = (hi >>> 8) & 0xff;
      out[offset + 1] = hi & 0xff;
    } else if (bytesPerLine === 3) {
      out[offset] = (hi >>> 8) & 0xff;
      out[offset + 1] = hi & 0xff;
      out[offset + 2] = (lo >>> 8) & 0xff;
    } else {
      out[offset] = (hi >>> 8) & 0xff;
      out[offset + 1] = hi & 0xff;
      out[offset + 2] = (lo >>> 8) & 0xff;
      out[offset + 3] = lo & 0xff;
    }
  }

  return out;
}

export function renderFallbackGlyph(
  char: string,
  charHeight: number
): { bitmap: Uint8Array; width: number } {
  const is32 = charHeight >= 32;
  const slotWidth = is32 ? 16 : 8;
  const rows = FALLBACK_5X7[char.toUpperCase()] ?? FALLBACK_5X7[' '];
  const scale = is32 ? 2 : 1;
  const drawW = 5 * scale;
  const drawH = 7 * scale;
  const offsetX = Math.floor((slotWidth - drawW) / 2);
  const offsetY = Math.floor((charHeight - drawH) / 2);

  const bitmap = packCharBitmap(slotWidth, charHeight, (x, y) => {
    const gx = Math.floor((x - offsetX) / scale);
    const gy = Math.floor((y - offsetY) / scale);
    if (gx < 0 || gx >= 5 || gy < 0 || gy >= 7) return false;
    return rows[gy][gx] === '1';
  });

  return { bitmap, width: slotWidth };
}

export function renderGlyphWithCanvas(
  char: string,
  charHeight: number,
  threshold = 115
): { bitmap: Uint8Array; width: number } {
  if (typeof document === 'undefined') {
    return renderFallbackGlyph(char, charHeight);
  }
  const is32 = charHeight >= 32;
  const halfWidth = is32 ? 16 : 8;
  const fullWidth = is32 ? 32 : 16;

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = 96;
  measureCanvas.height = charHeight;
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return renderFallbackGlyph(char, charHeight);

  const fontSize = Math.max(10, Math.round(charHeight * 0.78));
  const font = `700 ${fontSize}px "JetBrains Mono", "Courier New", monospace`;
  mctx.font = font;
  const metrics = mctx.measureText(char);
  const isWide = metrics.width > Math.floor(halfWidth * 1.25);
  const slotWidth = isWide ? fullWidth : halfWidth;

  const canvas = document.createElement('canvas');
  canvas.width = slotWidth;
  canvas.height = charHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return renderFallbackGlyph(char, charHeight);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, slotWidth, charHeight);
  ctx.font = font;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, slotWidth / 2, charHeight / 2 + 0.5);

  const imgData = ctx.getImageData(0, 0, slotWidth, charHeight).data;
  const bitmap = packCharBitmap(slotWidth, charHeight, (x, y) => {
    const idx = (y * slotWidth + x) * 4;
    return imgData[idx] >= threshold;
  });

  return { bitmap, width: slotWidth };
}

export function buildTextSendPlan(params: {
  text: string;
  color: string;
  bgColor?: string | null;
  animation: TextAnimation;
  speed: number;
  rainbowMode: number;
  saveSlot?: number;
  deviceWidth: number;
  deviceHeight: number;
}): SendPlan {
  const { cleanText, charColors } = parseColoredText(params.text, params.color);
  if (!cleanText.length) {
    throw new Error('Please enter some text to send.');
  }
  const textHeight = getCharHeightFromDevice(params.deviceHeight);
  const glyphs = [...cleanText].map((ch, idx) => {
    const { bitmap, width } = renderGlyphWithCanvas(ch, textHeight);
    return {
      bitmap,
      width,
      color: parseHexColor(charColors[idx] ?? params.color),
    };
  });

  return buildTextSendPlanFromGlyphs({
    glyphs,
    textHeight,
    animation: params.animation,
    speed: params.speed,
    rainbowMode: params.rainbowMode,
    color: params.color,
    bgColor: params.bgColor,
    saveSlot: params.saveSlot ?? 0,
    deviceWidth: params.deviceWidth,
    deviceHeight: params.deviceHeight,
    label: `Text "${cleanText.slice(0, 18)}${cleanText.length > 18 ? '…' : ''}"`,
  });
}

/**
 * Pure client-side helper to render a pixel buffer (RGBA hex strings or Uint8ClampedArray)
 * into a PNG Uint8Array using Canvas 2D — used for sending drawings and BlurHash art.
 */
export async function renderRgbaToPngBytes(
  width: number,
  height: number,
  rgba: Uint8ClampedArray
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  const imgData = new ImageData(new Uint8ClampedArray(rgba), width, height);
  ctx.putImageData(imgData, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to encode PNG.'));
    }, 'image/png');
  });
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Resize an uploaded image file to target matrix dimensions (crop or fit)
 * and return both the PNG bytes and RGBA preview pixels.
 */
export async function processImageFileToMatrix(
  file: File,
  targetWidth: number,
  targetHeight: number,
  fitMode: 'crop' | 'fit'
): Promise<{ pngBytes: Uint8Array; rgba: Uint8ClampedArray; isGif: boolean }> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');

  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const srcAspect = bitmap.width / bitmap.height;
  const dstAspect = targetWidth / targetHeight;

  let dx = 0;
  let dy = 0;
  let dw = targetWidth;
  let dh = targetHeight;

  if (fitMode === 'crop') {
    if (srcAspect > dstAspect) {
      dh = targetHeight;
      dw = Math.round(targetHeight * srcAspect);
      dx = Math.round((targetWidth - dw) / 2);
    } else {
      dw = targetWidth;
      dh = Math.round(targetWidth / srcAspect);
      dy = Math.round((targetHeight - dh) / 2);
    }
  } else {
    if (srcAspect > dstAspect) {
      dw = targetWidth;
      dh = Math.round(targetWidth / srcAspect);
      dy = Math.round((targetHeight - dh) / 2);
    } else {
      dh = targetHeight;
      dw = Math.round(targetHeight * srcAspect);
      dx = Math.round((targetWidth - dw) / 2);
    }
  }

  const srcWidth = bitmap.width;
  const srcHeight = bitmap.height;
  ctx.drawImage(bitmap, dx, dy, dw, dh);
  bitmap.close();

  const rgba = ctx.getImageData(0, 0, targetWidth, targetHeight).data;

  // If GIF is already small and exact matrix size, preserve animation bytes verbatim
  if (isGif && rawBytes.length < 48 * 1024 && srcWidth === targetWidth && srcHeight === targetHeight) {
    return { pngBytes: rawBytes, rgba: new Uint8ClampedArray(rgba), isGif: true };
  }

  const pngBytes = await renderRgbaToPngBytes(targetWidth, targetHeight, rgba);
  return { pngBytes, rgba: new Uint8ClampedArray(rgba), isGif: false };
}

/**
 * Generate a smooth offline BlurHash-inspired gradient plasma grid
 * (SuperIlu/iPixel-CLI `randhash` extension — zero external dependencies).
 */
export function generateRandhashRgba(
  width: number,
  height: number,
  seed: number = Date.now()
): { rgba: Uint8ClampedArray; hashLabel: string } {
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  const palette = [
    [rand() * 255, rand() * 255, rand() * 255],
    [rand() * 255, rand() * 255, rand() * 255],
    [rand() * 255, rand() * 255, rand() * 255],
    [rand() * 255, rand() * 255, rand() * 255],
  ];

  // Boost saturation slightly so LED panels look vivid
  const vivid = palette.map(([r, g, b]) => {
    const avg = (r + g + b) / 3;
    return [
      Math.max(0, Math.min(255, avg + (r - avg) * 1.65)),
      Math.max(0, Math.min(255, avg + (g - avg) * 1.65)),
      Math.max(0, Math.min(255, avg + (b - avg) * 1.65)),
    ];
  });

  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const v = height > 1 ? y / (height - 1) : 0;
    for (let x = 0; x < width; x++) {
      const u = width > 1 ? x / (width - 1) : 0;
      const w0 = (1 - u) * (1 - v);
      const w1 = u * (1 - v);
      const w2 = (1 - u) * v;
      const w3 = u * v;
      const idx = (y * width + x) * 4;
      rgba[idx] = Math.round(vivid[0][0] * w0 + vivid[1][0] * w1 + vivid[2][0] * w2 + vivid[3][0] * w3);
      rgba[idx + 1] = Math.round(vivid[0][1] * w0 + vivid[1][1] * w1 + vivid[2][1] * w2 + vivid[3][1] * w3);
      rgba[idx + 2] = Math.round(vivid[0][2] * w0 + vivid[1][2] * w1 + vivid[2][2] * w2 + vivid[3][2] * w3);
      rgba[idx + 3] = 255;
    }
  }

  const hashChars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let hashLabel = '';
  for (let i = 0; i < 8; i++) {
    hashLabel += hashChars[Math.floor(rand() * hashChars.length)];
  }

  return { rgba, hashLabel };
}
