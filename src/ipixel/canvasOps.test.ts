import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCropRect,
  flipRgbaHorizontal,
  flipRgbaVertical,
  floodFillRgba,
  invertRgba,
  shiftRgba,
} from './canvasOps';

test('computeCropRect covers target aspect ratio and respects zoom/rotation', () => {
  const rect = computeCropRect(1000, 1000, 64, 32, 1, 0, 0, 0);
  assert.equal(rect.rotW, 1000);
  assert.equal(rect.rotH, 1000);
  assert.equal(Math.round(rect.sw), 1000);
  assert.equal(Math.round(rect.sh), 500);
  assert.equal(Math.round(rect.sx), 0);
  assert.equal(Math.round(rect.sy), 250);

  const zoomed = computeCropRect(1000, 1000, 64, 32, 2, 1, 0, 90);
  assert.equal(Math.round(zoomed.sw), 500);
  assert.equal(Math.round(zoomed.sh), 250);
  // Panned right (+1) moves source crop left edge to 0
  assert.equal(Math.round(zoomed.sx), 0);
});

test('floodFillRgba fills only connected matching region', () => {
  const rgba = new Uint8ClampedArray(3 * 3 * 4);
  // Put a vertical wall at x=1 (white), fill left side (x=0) with red
  for (let y = 0; y < 3; y++) {
    const idx = (y * 3 + 1) * 4;
    rgba[idx] = 255;
    rgba[idx + 1] = 255;
    rgba[idx + 2] = 255;
    rgba[idx + 3] = 255;
  }
  const filled = floodFillRgba(rgba, 3, 3, 0, 0, [255, 0, 0], 255);
  assert.equal(filled[0], 255);
  assert.equal(filled[1], 0);
  // Wall stays white
  assert.equal(filled[4], 255);
  assert.equal(filled[5], 255);
  // Right column untouched (black/0)
  assert.equal(filled[8], 0);
});

test('flipRgbaHorizontal, flipRgbaVertical, shiftRgba, and invertRgba transform pixels accurately', () => {
  const rgba = new Uint8ClampedArray([
    10, 20, 30, 255,   40, 50, 60, 255,
    70, 80, 90, 255,   100, 110, 120, 255,
  ]);
  const fh = flipRgbaHorizontal(rgba, 2, 2);
  assert.deepEqual(Array.from(fh.slice(0, 4)), [40, 50, 60, 255]);
  assert.deepEqual(Array.from(fh.slice(4, 8)), [10, 20, 30, 255]);

  const fv = flipRgbaVertical(rgba, 2, 2);
  assert.deepEqual(Array.from(fv.slice(0, 4)), [70, 80, 90, 255]);

  const sh = shiftRgba(rgba, 2, 2, 1, 0);
  assert.deepEqual(Array.from(sh.slice(0, 4)), [40, 50, 60, 255]);

  const inv = invertRgba(rgba);
  assert.deepEqual(Array.from(inv.slice(0, 4)), [245, 235, 225, 255]);
});
