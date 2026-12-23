import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TextAnimation,
  TimerAction,
  DEFAULT_WINDOW_SIZE,
} from './constants';
import {
  chunkBytes,
  crc32,
  lenPrefixFor,
  reverseBitsOrderBytes,
} from './crc32';
import {
  buildGetDeviceInfoCommand,
  buildGetHwInfoCommand,
  buildImageSendPlan,
  buildTextProperties,
  buildTextSendPlanFromGlyphs,
  clearRomPlan,
  deleteSlotPlan,
  parseAckFrame,
  parseColoredText,
  parseDeviceInfo,
  parseHwInfo,
  setBrightnessPlan,
  setClockModePlan,
  setFunModePlan,
  setOrientationPlan,
  setPixelPlan,
  setPowerPlan,
  setRhythmMode2Plan,
  setRhythmModePlan,
  setScoresPlan,
  setTimePlan,
  setTimerPlan,
  showSlotPlan,
} from './protocol';
import { generateRandhashRgba, packCharBitmap, renderFallbackGlyph } from './bitmapFont';
import {
  buildDirectPixelPaintPlans,
  encodeRgbPngSync,
  encodeSinglePaletteGif,
  flattenRgbaToRgb,
  inspectPngHeader,
} from './encoders';

test('crc32 matches standard IEEE 802.3 vector', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(crc32(bytes), 0xcbf43926);
});

test('lenPrefixFor computes 2 + inner.length as uint16 LE', () => {
  const inner = new Uint8Array(100);
  const p = lenPrefixFor(inner);
  assert.deepEqual(Array.from(p), [102, 0]);
});

test('reverseBitsOrderBytes reverses each byte independently', () => {
  assert.deepEqual(
    Array.from(reverseBitsOrderBytes(new Uint8Array([0b10110001, 0b10000000]))),
    [0b10001101, 0b00000001]
  );
});

test('basic device control command byte layouts match iPixel-CLI verbatim', () => {
  assert.deepEqual(Array.from(setPowerPlan(true).windows[0].data), [5, 0, 7, 1, 1]);
  assert.deepEqual(Array.from(setPowerPlan(false).windows[0].data), [5, 0, 7, 1, 0]);
  assert.deepEqual(Array.from(setBrightnessPlan(80).windows[0].data), [5, 0, 4, 0x80, 80]);
  assert.deepEqual(Array.from(setOrientationPlan(2).windows[0].data), [5, 0, 6, 0x80, 2]);
  assert.deepEqual(Array.from(setTimerPlan(TimerAction.START).windows[0].data), [5, 0, 9, 0x80, 1]);
  assert.deepEqual(Array.from(setScoresPlan(12, 7).windows[0].data), [8, 0, 0x0a, 0x80, 12, 0, 7, 0]);
  assert.deepEqual(Array.from(setFunModePlan(true).windows[0].data), [5, 0, 4, 1, 1]);
  assert.deepEqual(Array.from(clearRomPlan().windows[0].data), [4, 0, 3, 0x80]);
  assert.deepEqual(Array.from(deleteSlotPlan(5).windows[0].data), [7, 0, 2, 1, 1, 0, 5]);
  assert.deepEqual(Array.from(showSlotPlan(3).windows[0].data), [7, 0, 8, 0x80, 1, 0, 3]);
  assert.deepEqual(Array.from(buildGetHwInfoCommand()), [4, 0, 5, 0x80]);
});

test('setPixelPlan encodes RGB + XY and disables ACK', () => {
  const plan = setPixelPlan(10, 5, '#ff8020', { width: 64, height: 32 });
  assert.equal(plan.windows[0].requiresAck, false);
  assert.deepEqual(
    Array.from(plan.windows[0].data),
    [10, 0, 5, 1, 0, 0xff, 0x80, 0x20, 10, 5]
  );
  assert.throws(() => setPixelPlan(64, 0, 'ff0000', { width: 64, height: 32 }));
});

test('setClockModePlan & setTimePlan encode date/time and weekday correctly', () => {
  // 2026-12-23 is a Wednesday -> weekday() + 1 == 3
  const date = new Date(2026, 11, 23, 14, 30, 55);
  const clock = setClockModePlan({ style: 4, date, showDate: true, format24: true });
  assert.deepEqual(Array.from(clock.windows[0].data), [11, 0, 6, 1, 4, 1, 1, 26, 12, 23, 3]);

  const time = setTimePlan(14, 30, 55);
  assert.deepEqual(Array.from(time.windows[0].data), [8, 0, 1, 0x80, 14, 30, 55, 0]);

  const devInfo = buildGetDeviceInfoCommand(date);
  assert.deepEqual(Array.from(devInfo), [8, 0, 1, 0x80, 14, 30, 55, 0]);
});

test('setRhythmMode plans disable ACK and validate ranges', () => {
  const plan = setRhythmModePlan(2, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.equal(plan.windows[0].requiresAck, false);
  assert.deepEqual(
    Array.from(plan.windows[0].data),
    [16, 0, 1, 2, 2, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  );

  const alt = setRhythmMode2Plan(1, 5);
  assert.equal(alt.windows[0].requiresAck, false);
  assert.deepEqual(Array.from(alt.windows[0].data), [6, 0, 0, 2, 5, 1]);
  assert.throws(() => setRhythmModePlan(9, []));
  assert.throws(() => setRhythmModePlan(0, [20]));
});

test('parseDeviceInfo and parseHwInfo parse replies accurately', () => {
  const infoReply = new Uint8Array([12, 0, 1, 0x80, 138, 0, 0, 0, 0, 0, 255, 0]);
  const info = parseDeviceInfo(infoReply);
  assert.equal(info.ledType, 10);
  assert.equal(info.width, 64);
  assert.equal(info.height, 32);
  assert.equal(info.passwordFlag, 255);

  const hwReply = new Uint8Array([8, 0, 5, 0x80, 2, 5, 1, 12]);
  const hw = parseHwInfo(hwReply);
  assert.equal(hw.mcuVersion, '2.05');
  assert.equal(hw.wifiVersion, '1.12');
});

test('parseAckFrame matches AckManager rules', () => {
  assert.equal(parseAckFrame(new Uint8Array([5, 0, 0, 0, 0])), 'window');
  assert.equal(parseAckFrame(new Uint8Array([5, 0, 0, 0, 1])), 'window');
  assert.equal(parseAckFrame(new Uint8Array([5, 0, 0, 0, 3])), 'all');
  assert.equal(parseAckFrame(new Uint8Array([4, 0, 0, 0, 1])), 'none');
  assert.equal(parseAckFrame(new Uint8Array([5, 0, 0, 0, 2])), 'none');
});

test('parseColoredText parses nested inline hex tags', () => {
  const { cleanText, charColors } = parseColoredText('A[#ff0000]B[#00ff00]C[/]D[/]E', '#ffffff');
  assert.equal(cleanText, 'ABCDE');
  assert.deepEqual(charColors, ['ffffff', 'ff0000', '00ff00', 'ff0000', 'ffffff']);
});

test('buildImageSendPlan splits large payloads into 12 KB windows with option 0x00 then 0x02', () => {
  const data = new Uint8Array(DEFAULT_WINDOW_SIZE + 500);
  data.fill(0xab);
  const plan = buildImageSendPlan(data, false, 2);
  assert.equal(plan.windows.length, 2);

  // First window: [lenLo, lenHi, 0x02, 0x00, 0x00, size(4), crc(4), 0x00, saveSlot(2), payload...]
  const w0 = plan.windows[0].data;
  assert.equal(w0[2], 0x02);
  assert.equal(w0[4], 0x00);
  assert.equal(w0[14], 2); // save_slot

  // Second window option byte is 0x02
  const w1 = plan.windows[1].data;
  assert.equal(w1[2], 0x02);
  assert.equal(w1[4], 0x02);
  assert.equal(w1.length, 2 + 13 + 500);

  // GIF sets type byte 0x03 and tail [0x02, slot]
  const gifPlan = buildImageSendPlan(new Uint8Array(64), true, 1);
  assert.equal(gifPlan.windows[0].data[2], 0x03);
  assert.equal(gifPlan.windows[0].data[13], 0x02);
  assert.equal(gifPlan.windows[0].data[14], 1);
});

test('buildTextProperties and buildTextSendPlanFromGlyphs encode exact header', () => {
  const props = buildTextProperties({
    animation: TextAnimation.SCROLL_LEFT,
    speed: 75,
    rainbowMode: 2,
    colorBytes: [255, 100, 0],
    bgColorBytes: [10, 20, 30],
  });
  assert.deepEqual(Array.from(props), [0, 1, 1, 1, 75, 2, 255, 100, 0, 1, 10, 20, 30]);

  const g = renderFallbackGlyph('A', 16);
  const plan = buildTextSendPlanFromGlyphs({
    glyphs: [{ bitmap: g.bitmap, width: g.width, color: [255, 115, 22] }],
    textHeight: 16,
    animation: TextAnimation.STATIC,
    speed: 80,
    rainbowMode: 0,
    color: '#ff7316',
    deviceWidth: 64,
    deviceHeight: 32,
  });
  assert.equal(plan.windows.length, 1);
  assert.equal(plan.windows[0].data[2], 0x00);
  assert.equal(plan.windows[0].data[3], 0x01);
  assert.equal(plan.windows[0].data[4], 0x00);

  assert.throws(() =>
    buildTextSendPlanFromGlyphs({
      glyphs: [{ bitmap: g.bitmap, width: g.width, color: [255, 255, 255] }],
      textHeight: 16,
      animation: TextAnimation.SCROLL_UP,
      speed: 80,
      rainbowMode: 0,
      color: '#ffffff',
      deviceWidth: 64,
      deviceHeight: 32,
    })
  );
});

test('packCharBitmap, chunkBytes, and generateRandhashRgba produce expected lengths', () => {
  const packed = packCharBitmap(8, 2, (x, y) => (x === 0 && y === 0) || (x === 7 && y === 1));
  assert.deepEqual(Array.from(packed), [0b10000000, 0b00000001]);

  const chunks = chunkBytes(new Uint8Array(50), 20);
  assert.deepEqual(chunks.map((c) => c.length), [20, 20, 10]);

  const hash = generateRandhashRgba(32, 16, 42);
  assert.equal(hash.rgba.length, 32 * 16 * 4);
  assert.equal(hash.hashLabel.length, 8);
});

test('flattenRgbaToRgb composites transparency onto solid black', () => {
  const rgba = new Uint8ClampedArray([
    255, 0, 0, 255, // opaque red
    200, 100, 50, 0, // fully transparent -> black
    200, 100, 0, 128, // ~50% alpha
  ]);
  const rgb = flattenRgbaToRgb(rgba);
  assert.deepEqual(Array.from(rgb.slice(0, 6)), [255, 0, 0, 0, 0, 0]);
  assert.ok(rgb[6] >= 99 && rgb[6] <= 101);
  assert.ok(rgb[7] >= 49 && rgb[7] <= 51);
  assert.equal(rgb[8], 0);
});

test('encodeRgbPngSync emits strict 24-bit RGB non-interlaced PNG with valid IHDR/IEND', () => {
  const rgba = new Uint8ClampedArray(4 * 2 * 4);
  rgba.set([255, 115, 22, 128], 0); // semi-transparent orange -> flattened opaque
  const png = encodeRgbPngSync(4, 2, rgba);
  const info = inspectPngHeader(png);
  assert.equal(info.validSignature, true);
  assert.equal(info.width, 4);
  assert.equal(info.height, 2);
  assert.equal(info.bitDepth, 8);
  assert.equal(info.colorType, 2); // RGB (NO alpha!)
  assert.equal(info.interlace, 0);
  // Ends with IEND chunk marker
  assert.deepEqual(Array.from(png.slice(png.length - 8, png.length - 4)), [73, 69, 78, 68]);
});

test('encodeSinglePaletteGif produces GIF89a with shared global palette and zero local color tables', () => {
  const f1 = new Uint8ClampedArray(4 * 4 * 4);
  const f2 = new Uint8ClampedArray(4 * 4 * 4);
  f1.fill(255);
  f2.set([255, 0, 0, 255], 0);
  const gif = encodeSinglePaletteGif(4, 4, [
    { rgba: f1, durationMs: 100 },
    { rgba: f2, durationMs: 120 },
  ]);
  const sig = String.fromCharCode(...gif.slice(0, 6));
  assert.equal(sig, 'GIF89a');
  assert.equal(gif[10], 0xf7); // Global Color Table flag=1, 256 colors
  assert.equal(gif[gif.length - 1], 0x3b); // GIF trailer
  // Verify every Image Descriptor (0x2C) has packed byte 0x00 (no local color table)
  let descriptorCount = 0;
  for (let i = 0; i < gif.length - 9; i++) {
    if (gif[i] === 0x2c && gif[i + 1] === 0 && gif[i + 2] === 0 && gif[i + 3] === 0 && gif[i + 4] === 0) {
      assert.equal(gif[i + 9], 0x00);
      descriptorCount++;
    }
  }
  assert.ok(descriptorCount >= 2);
});

test('buildDirectPixelPaintPlans enables fun mode first and skips pitch-black pixels', () => {
  const rgba = new Uint8ClampedArray(4 * 2 * 4);
  rgba.set([255, 0, 128, 255], 0); // (0,0) lit
  rgba.set([0, 255, 0, 255], (1 * 4 + 3) * 4); // (3,1) lit
  rgba.set([255, 255, 255, 0], 4); // (1,0) transparent -> skipped
  const plans = buildDirectPixelPaintPlans(4, 2, rgba);
  assert.equal(plans[0].id, 'set_fun_mode');
  assert.equal(plans.length, 3); // fun_mode + 2 lit pixels
  assert.deepEqual(Array.from(plans[1].windows[0].data), [10, 0, 5, 1, 0, 255, 0, 128, 0, 0]);
  assert.deepEqual(Array.from(plans[2].windows[0].data), [10, 0, 5, 1, 0, 0, 255, 0, 3, 1]);
});
