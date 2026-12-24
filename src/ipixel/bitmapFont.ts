/**
 * Offline glyph bitmap encoder & universal image-to-matrix converter.
 * Fixes every iPixel / pypixelcolor upload quirk:
 *   - Accepts ANY image format (PNG, JPG, WebP, GIF, BMP, TIFF, AVIF, SVG, ICO, HEIC where supported)
 *   - Handles EXIF rotation automatically
 *   - Flattens ALL transparency onto solid black (#000000) — fixes pypixelcolor #74
 *   - Emits strict 24-bit RGB PNG (no alpha, non-interlaced, zero metadata)
 *   - Re-encodes animated GIFs with a single shared Global Color Table and no local color tables — fixes pypixelcolor #96 & #66
 */

import { parseHexColor } from './crc32';
import { computeCropRect, type CropParams } from './canvasOps';
import {
  adjustRgba,
  encodeRgbPng,
  encodeSinglePaletteGif,
  hasTransparentPixels,
  type GifFrameInput,
} from './encoders';
import {
  buildTextSendPlanFromGlyphs,
  getCharHeightFromDevice,
  parseColoredText,
  type SendPlan,
} from './protocol';
import type { TextAnimation } from './constants';

export type FitMode = 'crop' | 'fit' | 'stretch';
export type ScaleQuality = 'smooth' | 'crisp';

export interface ProcessedImageResult {
  bytes: Uint8Array;
  rgba: Uint8ClampedArray;
  isGif: boolean;
  frameCount: number;
  report: string;
}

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

/** Always encode board PNGs as strict 24-bit RGB (no alpha, no metadata). */
export async function renderRgbaToPngBytes(
  width: number,
  height: number,
  rgba: Uint8ClampedArray
): Promise<Uint8Array> {
  return await encodeRgbPng(width, height, rgba);
}

function drawResizedToCanvas(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  fitMode: FitMode,
  scaleQuality: ScaleQuality
): { rgba: Uint8ClampedArray; hadAlpha: boolean } {
  ctx.clearRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = scaleQuality === 'smooth';
  if (scaleQuality === 'smooth') {
    ctx.imageSmoothingQuality = 'high';
  }

  let dx = 0;
  let dy = 0;
  let dw = targetW;
  let dh = targetH;

  if (fitMode !== 'stretch' && srcW > 0 && srcH > 0) {
    const srcAspect = srcW / srcH;
    const dstAspect = targetW / targetH;
    if (fitMode === 'crop') {
      if (srcAspect > dstAspect) {
        dh = targetH;
        dw = Math.round(targetH * srcAspect);
        dx = Math.round((targetW - dw) / 2);
      } else {
        dw = targetW;
        dh = Math.round(targetW / srcAspect);
        dy = Math.round((targetH - dh) / 2);
      }
    } else {
      if (srcAspect > dstAspect) {
        dw = targetW;
        dh = Math.round(targetW / srcAspect);
        dy = Math.round((targetH - dh) / 2);
      } else {
        dh = targetH;
        dw = Math.round(targetH * srcAspect);
        dx = Math.round((targetW - dw) / 2);
      }
    }
  }

  ctx.drawImage(source, dx, dy, dw, dh);
  const rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, targetW, targetH).data);
  const hadAlpha = hasTransparentPixels(rgba);
  if (hadAlpha) {
    // Composite transparent pixels cleanly onto solid black (#000000)
    for (let i = 0; i < rgba.length; i += 4) {
      const a = rgba[i + 3] / 255;
      rgba[i] = Math.round(rgba[i] * a);
      rgba[i + 1] = Math.round(rgba[i + 1] * a);
      rgba[i + 2] = Math.round(rgba[i + 2] * a);
      rgba[i + 3] = 255;
    }
  }
  return { rgba, hadAlpha };
}

async function decodeStaticImage(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  // Stage 1: createImageBitmap with EXIF orientation applied automatically
  if (typeof createImageBitmap !== 'undefined') {
    try {
      const bm = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bm, width: bm.width, height: bm.height, cleanup: () => bm.close() };
    } catch {
      try {
        const bm = await createImageBitmap(file);
        return { source: bm, width: bm.width, height: bm.height, cleanup: () => bm.close() };
      } catch {
        // Fall through to HTMLImageElement decoder
      }
    }
  }

  // Stage 2: HTMLImageElement via Blob URL (handles SVGs & older Android WebViews)
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode "${file.name}". Try exporting as PNG or JPG.`));
      el.src = url;
    });
    const w = img.naturalWidth || img.width || 64;
    const h = img.naturalHeight || img.height || 64;
    return {
      source: img,
      width: w,
      height: h,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

interface ImageDecoderLike {
  tracks: { ready: Promise<void>; selectedTrack?: { frameCount: number } | null };
  decode(options?: { frameIndex?: number }): Promise<{
    image: VideoFrame & { duration?: number; close(): void };
  }>;
  close(): void;
}

/**
 * Decode multi-frame animated GIF using WebCodecs ImageDecoder when available,
 * flatten EVERY frame onto solid black, resize uniformly, and re-encode with
 * ONE shared Global Color Table & NO local color tables (fixes pypixelcolor #96 & #66).
 */
async function tryProcessAnimatedGif(
  rawBytes: Uint8Array,
  targetW: number,
  targetH: number,
  fitMode: FitMode,
  scaleQuality: ScaleQuality,
  brightnessAdjust: number,
  contrastAdjust: number
): Promise<ProcessedImageResult | null> {
  const DecoderCtor = (globalThis as unknown as {
    ImageDecoder?: new (init: { data: BufferSource; type: string }) => ImageDecoderLike;
  }).ImageDecoder;

  if (!DecoderCtor) return null;

  let decoder: ImageDecoderLike | null = null;
  try {
    decoder = new DecoderCtor({ data: rawBytes.slice(), type: 'image/gif' });
    await decoder.tracks.ready;
    const track = decoder.tracks.selectedTrack;
    const totalFrames = Math.min(track?.frameCount ?? 1, 60); // cap at 60 frames for reliable BLE upload
    if (totalFrames <= 1) {
      decoder.close();
      return null; // Let static 24-bit RGB PNG pipeline handle single-frame GIFs
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      decoder.close();
      return null;
    }

    const frames: GifFrameInput[] = [];
    let srcW = 0;
    let srcH = 0;
    let flattenedAlpha = false;

    for (let i = 0; i < totalFrames; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      srcW = image.displayWidth || image.codedWidth || targetW;
      srcH = image.displayHeight || image.codedHeight || targetH;
      const { rgba: rawRgba, hadAlpha } = drawResizedToCanvas(ctx, image, srcW, srcH, targetW, targetH, fitMode, scaleQuality);
      if (hadAlpha) flattenedAlpha = true;
      const adjusted = adjustRgba(rawRgba, brightnessAdjust, contrastAdjust);
      const durationMs = image.duration ? Math.max(20, Math.round(image.duration / 1000)) : 100;
      image.close();
      frames.push({ rgba: adjusted, durationMs });
    }

    const gifBytes = encodeSinglePaletteGif(targetW, targetH, frames);
    const kb = (gifBytes.length / 1024).toFixed(1);
    const notes = ['shared palette', 'no local tables'];
    if (flattenedAlpha) notes.push('alpha flattened');

    return {
      bytes: gifBytes,
      rgba: frames[0].rgba,
      isGif: true,
      frameCount: frames.length,
      report: `GIF ${srcW}×${srcH} (${frames.length}f) → ${targetW}×${targetH} GIF89a · ${kb} KB · ${notes.join(', ')}`,
    };
  } catch {
    return null;
  } finally {
    try {
      decoder?.close();
    } catch {
      // Ignore close error
    }
  }
}

/**
 * Universal image loader: accepts ANY image format and ALWAYS converts it into
 * a clean, stripped, zero-alpha 24-bit RGB PNG (or single-global-palette GIF89a
 * for animated GIFs) that iPixel boards actually accept.
 */
export async function processImageFileToMatrix(
  file: File,
  targetWidth: number,
  targetHeight: number,
  fitMode: FitMode = 'crop',
  scaleQuality: ScaleQuality = 'smooth',
  brightnessAdjust = 0,
  contrastAdjust = 0
): Promise<ProcessedImageResult> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const isGifSignature =
    rawBytes.length >= 6 &&
    rawBytes[0] === 0x47 && // G
    rawBytes[1] === 0x49 && // I
    rawBytes[2] === 0x46;   // F
  const isGif = isGifSignature || file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');

  // If animated GIF, re-encode with single shared global palette & zero transparency
  if (isGif) {
    const gifRes = await tryProcessAnimatedGif(
      rawBytes,
      targetWidth,
      targetHeight,
      fitMode,
      scaleQuality,
      brightnessAdjust,
      contrastAdjust
    );
    if (gifRes) return gifRes;
  }

  // Universal static path: decode ANY format -> EXIF-corrected -> flattened solid-black -> 24-bit RGB PNG
  const decoded = await decodeStaticImage(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const { rgba: rawRgba, hadAlpha } = drawResizedToCanvas(
      ctx,
      decoded.source,
      decoded.width,
      decoded.height,
      targetWidth,
      targetHeight,
      fitMode,
      scaleQuality
    );
    const finalRgba = adjustRgba(rawRgba, brightnessAdjust, contrastAdjust);

    // Force every pixel opaque in preview buffer too
    for (let i = 3; i < finalRgba.length; i += 4) {
      finalRgba[i] = 255;
    }

    const pngBytes = await encodeRgbPng(targetWidth, targetHeight, finalRgba);
    const origExt = (file.name.split('.').pop() || file.type.split('/')[1] || 'IMG').toUpperCase();
    const kb = (pngBytes.length / 1024).toFixed(1);
    const notes = ['24-bit RGB', 'EXIF stripped'];
    if (hadAlpha) notes.push('alpha flattened');
    if (isGif) notes.push('static frame');

    return {
      bytes: pngBytes,
      rgba: finalRgba,
      isGif: false,
      frameCount: 1,
      report: `${origExt} ${decoded.width}×${decoded.height} → ${targetWidth}×${targetHeight} PNG · ${kb} KB · ${notes.join(', ')}`,
    };
  } finally {
    decoded.cleanup();
  }
}

/**
 * Quick check for whether a File is a multi-frame animated GIF (so static uploads
 * open the interactive cropper while animated GIFs keep all frames intact).
 */
export async function isAnimatedGifFile(file: File): Promise<boolean> {
  const isGifName = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
  if (!isGifName) return false;
  try {
    const raw = new Uint8Array(await file.arrayBuffer());
    if (raw.length < 6 || raw[0] !== 0x47 || raw[1] !== 0x49 || raw[2] !== 0x46) return false;
    const DecoderCtor = (globalThis as unknown as {
      ImageDecoder?: new (init: { data: BufferSource; type: string }) => ImageDecoderLike;
    }).ImageDecoder;
    if (!DecoderCtor) return false;
    const decoder = new DecoderCtor({ data: raw.slice(), type: 'image/gif' });
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
    decoder.close();
    return count > 1;
  } catch {
    return false;
  }
}

/**
 * Render an image with exact user-selected crop rectangle, rotation, and flips,
 * flatten transparency onto solid black, and encode strict 24-bit RGB PNG.
 */
export async function processImageFileWithCrop(
  file: File,
  targetWidth: number,
  targetHeight: number,
  crop: CropParams,
  scaleQuality: ScaleQuality = 'smooth',
  brightnessAdjust = 0,
  contrastAdjust = 0
): Promise<ProcessedImageResult> {
  const decoded = await decodeStaticImage(file);
  try {
    const { sx, sy, sw, sh, rotW, rotH } = computeCropRect(
      decoded.width,
      decoded.height,
      targetWidth,
      targetHeight,
      crop.zoom,
      crop.offsetX,
      crop.offsetY,
      crop.rotation
    );

    // Step 1: orient/flip source onto intermediate canvas
    const orientCanvas = document.createElement('canvas');
    orientCanvas.width = rotW;
    orientCanvas.height = rotH;
    const octx = orientCanvas.getContext('2d');
    if (!octx) throw new Error('Canvas 2D context unavailable.');
    octx.save();
    octx.translate(rotW / 2, rotH / 2);
    octx.rotate((crop.rotation * Math.PI) / 180);
    octx.scale(crop.flipX ? -1 : 1, crop.flipY ? -1 : 1);
    octx.drawImage(decoded.source, -decoded.width / 2, -decoded.height / 2, decoded.width, decoded.height);
    octx.restore();

    // Step 2: sample exact crop rect onto target matrix canvas
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = scaleQuality === 'smooth';
    if (scaleQuality === 'smooth') ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(orientCanvas, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);

    const rawRgba = new Uint8ClampedArray(ctx.getImageData(0, 0, targetWidth, targetHeight).data);
    const hadAlpha = hasTransparentPixels(rawRgba);
    if (hadAlpha) {
      for (let i = 0; i < rawRgba.length; i += 4) {
        const a = rawRgba[i + 3] / 255;
        rawRgba[i] = Math.round(rawRgba[i] * a);
        rawRgba[i + 1] = Math.round(rawRgba[i + 1] * a);
        rawRgba[i + 2] = Math.round(rawRgba[i + 2] * a);
        rawRgba[i + 3] = 255;
      }
    }

    const finalRgba = adjustRgba(rawRgba, brightnessAdjust, contrastAdjust);
    for (let i = 3; i < finalRgba.length; i += 4) finalRgba[i] = 255;

    const pngBytes = await encodeRgbPng(targetWidth, targetHeight, finalRgba);
    const origExt = (file.name.split('.').pop() || file.type.split('/')[1] || 'IMG').toUpperCase();
    const kb = (pngBytes.length / 1024).toFixed(1);
    const notes = ['cropped', '24-bit RGB', 'EXIF stripped'];
    if (hadAlpha) notes.push('alpha flattened');

    return {
      bytes: pngBytes,
      rgba: finalRgba,
      isGif: false,
      frameCount: 1,
      report: `${origExt} ${decoded.width}×${decoded.height} → ${targetWidth}×${targetHeight} PNG · ${kb} KB · ${notes.join(', ')}`,
    };
  } finally {
    decoded.cleanup();
  }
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
