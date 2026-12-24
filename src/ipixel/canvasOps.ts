/**
 * Pure, deterministic pixel-buffer operations & crop math for the iPixel matrix editor.
 * Zero DOM dependencies so every function is fast and unit-testable in Node.
 */

export interface CropParams {
  /** Normalized pan offset relative to viewport center (-1..1 range typical, clamped by helper) */
  offsetX: number;
  offsetY: number;
  /** Zoom multiplier >= 1.0 */
  zoom: number;
  /** Rotation in degrees (0, 90, 180, 270) */
  rotation: 0 | 90 | 180 | 270;
  flipX: boolean;
  flipY: boolean;
}

export interface CropSourceRect {
  /** Source rectangle in rotated-image pixel coordinates */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Effective rotated image dimensions */
  rotW: number;
  rotH: number;
}

/**
 * Compute the exact pixel rectangle to sample from an oriented source image
 * so it fills a target matrix aspect ratio at the requested zoom and pan.
 */
export function computeCropRect(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
  rotation: 0 | 90 | 180 | 270 = 0
): CropSourceRect {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const safeTgtW = Math.max(1, targetW);
  const safeTgtH = Math.max(1, targetH);

  const isQuarter = rotation === 90 || rotation === 270;
  const rotW = isQuarter ? safeSrcH : safeSrcW;
  const rotH = isQuarter ? safeSrcW : safeSrcH;

  const srcAspect = rotW / rotH;
  const dstAspect = safeTgtW / safeTgtH;

  // Base cover rectangle at zoom = 1
  let baseW: number;
  let baseH: number;
  if (srcAspect > dstAspect) {
    baseH = rotH;
    baseW = rotH * dstAspect;
  } else {
    baseW = rotW;
    baseH = rotW / dstAspect;
  }

  const clampedZoom = Math.max(0.25, Math.min(8, zoom));
  const sw = Math.min(rotW * 4, baseW / clampedZoom);
  const sh = Math.min(rotH * 4, baseH / clampedZoom);

  // Max allowed pan so crop stays inside image when zoomed in (or centered when zoomed out)
  const maxPanX = Math.max(0, (rotW - sw) / 2);
  const maxPanY = Math.max(0, (rotH - sh) / 2);

  const cx = rotW / 2 - Math.max(-1, Math.min(1, offsetX)) * maxPanX;
  const cy = rotH / 2 - Math.max(-1, Math.min(1, offsetY)) * maxPanY;

  return {
    sx: cx - sw / 2,
    sy: cy - sh / 2,
    sw,
    sh,
    rotW,
    rotH,
  };
}

/** Iterative 4-connected flood fill (paint bucket) on an RGBA pixel buffer. */
export function floodFillRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillRgb: [number, number, number],
  fillAlpha = 255
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  if (startX < 0 || startX >= width || startY < 0 || startY >= height) return out;

  const startIdx = (startY * width + startX) * 4;
  const tr = out[startIdx];
  const tg = out[startIdx + 1];
  const tb = out[startIdx + 2];
  const ta = out[startIdx + 3];

  if (tr === fillRgb[0] && tg === fillRgb[1] && tb === fillRgb[2] && ta === fillAlpha) {
    return out;
  }

  const stack: Array<[number, number]> = [[startX, startY]];
  const visited = new Uint8Array(width * height);

  while (stack.length > 0) {
    const [x, y] = stack.pop()!;
    if (x < 0 || x >= width || y < 0 || y >= height) continue;
    const cell = y * width + x;
    if (visited[cell]) continue;

    const idx = cell * 4;
    if (out[idx] !== tr || out[idx + 1] !== tg || out[idx + 2] !== tb || out[idx + 3] !== ta) {
      continue;
    }

    visited[cell] = 1;
    out[idx] = fillRgb[0];
    out[idx + 1] = fillRgb[1];
    out[idx + 2] = fillRgb[2];
    out[idx + 3] = fillAlpha;

    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }

  return out;
}

/** Mirror RGBA buffer horizontally. */
export function flipRgbaHorizontal(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const si = (y * width + x) * 4;
      const di = (y * width + (width - 1 - x)) * 4;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
      out[di + 3] = rgba[si + 3];
    }
  }
  return out;
}

/** Mirror RGBA buffer vertically. */
export function flipRgbaVertical(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const si = (y * width + x) * 4;
      const di = ((height - 1 - y) * width + x) * 4;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
      out[di + 3] = rgba[si + 3];
    }
  }
  return out;
}

/** Shift (wrap-around nudge) RGBA buffer by dx, dy pixels. */
export function shiftRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  dx: number,
  dy: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  for (let y = 0; y < height; y++) {
    const sy = ((y - dy) % height + height) % height;
    for (let x = 0; x < width; x++) {
      const sx = ((x - dx) % width + width) % width;
      const si = (sy * width + sx) * 4;
      const di = (y * width + x) * 4;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
      out[di + 3] = rgba[si + 3];
    }
  }
  return out;
}

/** Invert visible RGB channels while keeping pure black background optional/preserved. */
export function invertRgba(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) {
    out[i] = 255 - rgba[i];
    out[i + 1] = 255 - rgba[i + 1];
    out[i + 2] = 255 - rgba[i + 2];
    out[i + 3] = 255;
  }
  return out;
}
