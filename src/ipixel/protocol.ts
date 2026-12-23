/**
 * Exact byte-level iPixel Color BLE protocol implementation.
 * Ported directly from https://github.com/SuperIlu/iPixel-CLI (pypixelcolor).
 */

import {
  DEFAULT_CHUNK_SIZE,
  DEFAULT_WINDOW_SIZE,
  DEVICE_TYPE_MAP,
  LED_SIZE_MAP,
  TextAnimation,
  TimerAction,
} from './constants';
import {
  concatBytes,
  crc32,
  lenPrefixFor,
  normalizeHex,
  parseHexColor,
  reverseBitsOrderBytes,
  uint32LE,
} from './crc32';

export interface DeviceInfo {
  deviceType: number;
  ledType: number;
  width: number;
  height: number;
  mcuVersion: string;
  wifiVersion: string;
  hasWifi: boolean;
  passwordFlag: number;
}

export interface SendWindow {
  data: Uint8Array;
  requiresAck: boolean;
}

export interface AckPolicy {
  ackPerWindow: boolean;
  ackFinal: boolean;
}

export interface SendPlan {
  id: string;
  windows: SendWindow[];
  chunkSize: number;
  windowSize: number;
  ackPolicy: AckPolicy;
  expectsResponse?: 'device_info' | 'hw_info';
  summary?: string;
}

export type AckSignal = 'none' | 'window' | 'all';

export function singleWindowPlan(
  id: string,
  data: Uint8Array,
  options: {
    requiresAck?: boolean;
    chunkSize?: number;
    windowSize?: number;
    ackFinal?: boolean;
    expectsResponse?: 'device_info' | 'hw_info';
    summary?: string;
  } = {}
): SendPlan {
  const requiresAck = options.requiresAck ?? true;
  return {
    id,
    windows: [{ data, requiresAck }],
    chunkSize: options.chunkSize ?? DEFAULT_CHUNK_SIZE,
    windowSize: options.windowSize ?? DEFAULT_WINDOW_SIZE,
    ackPolicy: {
      ackPerWindow: requiresAck,
      ackFinal: options.ackFinal ?? false,
    },
    expectsResponse: options.expectsResponse,
    summary: options.summary,
  };
}

/**
 * Matches AckManager.make_notify_handler in iPixel-CLI:
 * Protocol: 0x05 ... code in data[4]
 *   0 or 1 -> window ACK
 *   3      -> window + final ACK
 */
export function parseAckFrame(data: Uint8Array): AckSignal {
  if (data.length < 5 || data[0] !== 0x05) return 'none';
  const code = data[4];
  if (code === 0 || code === 1) return 'window';
  if (code === 3) return 'all';
  return 'none';
}

export function buildGetDeviceInfoCommand(now: Date = new Date()): Uint8Array {
  return new Uint8Array([
    8,
    0,
    1,
    0x80,
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
    0,
  ]);
}

export function buildGetHwInfoCommand(): Uint8Array {
  return new Uint8Array([4, 0, 5, 0x80]);
}

export function parseDeviceInfo(response: Uint8Array): DeviceInfo {
  if (response.length < 5) {
    throw new Error(`Device info reply too short: got ${response.length} bytes, need at least 5`);
  }
  const deviceType = response[4];
  const ledType = DEVICE_TYPE_MAP[deviceType] ?? 0;
  const [width, height] = LED_SIZE_MAP[ledType] ?? [64, 64];
  const passwordFlag = response.length >= 11 ? response[10] : 255;

  return {
    deviceType,
    ledType,
    width,
    height,
    mcuVersion: 'unknown',
    wifiVersion: 'unknown',
    hasWifi: false,
    passwordFlag,
  };
}

export function parseHwInfo(response: Uint8Array): { mcuVersion: string; wifiVersion: string } {
  if (response.length < 8) {
    throw new Error(`Version reply too short: got ${response.length} bytes, need 8`);
  }
  if (response[2] !== 5 || response[3] !== 0x80) {
    throw new Error('Unexpected opcode in version reply (expected 0x8005)');
  }
  const mcuVersion = `${response[4]}.${String(response[5]).padStart(2, '0')}`;
  const wifiVersion = `${response[6]}.${String(response[7]).padStart(2, '0')}`;
  return { mcuVersion, wifiVersion };
}

export function getCharHeightFromDevice(height: number): number {
  return height <= 20 ? 16 : height;
}

export function setPowerPlan(on: boolean): SendPlan {
  const payload = new Uint8Array([5, 0, 7, 1, on ? 1 : 0]);
  return singleWindowPlan('set_power', payload, {
    summary: on ? 'Power ON' : 'Power OFF',
  });
}

export function setBrightnessPlan(level: number): SendPlan {
  const val = Math.round(level);
  if (val < 0 || val > 100) {
    throw new Error('Brightness level must be between 0 and 100.');
  }
  const payload = new Uint8Array([5, 0, 4, 0x80, val]);
  return singleWindowPlan('set_brightness', payload, {
    summary: `Brightness ${val}%`,
  });
}

export function setOrientationPlan(orientation: number): SendPlan {
  const val = Math.round(orientation);
  if (val < 0 || val > 3) {
    throw new Error('Orientation must be between 0 and 3.');
  }
  const payload = new Uint8Array([5, 0, 6, 0x80, val]);
  return singleWindowPlan('set_orientation', payload, {
    summary: `Orientation ${val * 90}°`,
  });
}

export function setTimePlan(hour?: number, minute?: number, second?: number): SendPlan {
  const now = new Date();
  const h = hour ?? now.getHours();
  const m = minute ?? now.getMinutes();
  const s = second ?? now.getSeconds();
  if (h < 0 || h > 23) throw new Error('Hour must be between 0 and 23.');
  if (m < 0 || m > 59) throw new Error('Minute must be between 0 and 59.');
  if (s < 0 || s > 59) throw new Error('Second must be between 0 and 59.');
  const payload = new Uint8Array([8, 0, 1, 0x80, h, m, s, 0]);
  return singleWindowPlan('set_time', payload, {
    summary: `Sync time ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
  });
}

export function setClockModePlan(params: {
  style?: number;
  date?: Date;
  showDate?: boolean;
  format24?: boolean;
}): SendPlan {
  const style = Math.round(params.style ?? 1);
  if (style < 0 || style > 8) {
    throw new Error('Clock style must be between 0 and 8.');
  }
  const d = params.date ?? new Date();
  const year = d.getFullYear() % 100;
  const month = d.getMonth() + 1;
  const day = d.getDate();
  // JS getDay(): 0 = Sun, 1 = Mon ... 6 = Sat -> Python weekday()+1: Mon=1 ... Sun=7
  const dayOfWeek = d.getDay() === 0 ? 7 : d.getDay();
  const showDate = params.showDate ?? true;
  const format24 = params.format24 ?? true;

  const payload = new Uint8Array([
    11,
    0,
    6,
    1,
    style & 0xff,
    format24 ? 1 : 0,
    showDate ? 1 : 0,
    year & 0xff,
    month & 0xff,
    day & 0xff,
    dayOfWeek & 0xff,
  ]);
  return singleWindowPlan('set_clock_mode', payload, {
    summary: `Clock style ${style} (${format24 ? '24h' : '12h'}${showDate ? ', date' : ''})`,
  });
}

export function setTimerPlan(action: TimerAction): SendPlan {
  const payload = new Uint8Array([5, 0, 9, 0x80, action]);
  const labels = {
    [TimerAction.STOP]: 'Timer stop',
    [TimerAction.START]: 'Timer start',
    [TimerAction.PAUSE]: 'Timer pause',
  };
  return singleWindowPlan('set_timer', payload, {
    summary: labels[action],
  });
}

export function setScoresPlan(scoreP1: number, scoreP2: number): SendPlan {
  const p1 = Math.round(scoreP1);
  const p2 = Math.round(scoreP2);
  if (p1 < 0 || p1 > 99) throw new Error('Player 1 score must be between 0 and 99.');
  if (p2 < 0 || p2 > 99) throw new Error('Player 2 score must be between 0 and 99.');
  const payload = new Uint8Array([8, 0, 0x0a, 0x80, p1, 0, p2, 0]);
  return singleWindowPlan('set_scores', payload, {
    summary: `Scores ${p1} – ${p2}`,
  });
}

export function setFunModePlan(enable: boolean): SendPlan {
  const payload = new Uint8Array([5, 0, 4, 1, enable ? 1 : 0]);
  return singleWindowPlan('set_fun_mode', payload, {
    summary: enable ? 'Fun mode ON' : 'Fun mode OFF',
  });
}

export function setPixelPlan(
  x: number,
  y: number,
  color: string,
  bounds?: { width: number; height: number }
): SendPlan {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (bounds && (xi < 0 || xi >= bounds.width || yi < 0 || yi >= bounds.height)) {
    throw new Error(`Pixel (${xi},${yi}) out of bounds for ${bounds.width}×${bounds.height}.`);
  }
  const [r, g, b] = parseHexColor(color, 'Pixel color');
  const payload = new Uint8Array([10, 0, 5, 1, 0, r, g, b, xi, yi]);
  // Fire-and-forget: panel does not ACK individual pixel writes
  return singleWindowPlan('set_pixel', payload, {
    requiresAck: false,
    summary: `Pixel (${xi},${yi}) #${normalizeHex(color).toUpperCase()}`,
  });
}

export function setRhythmModePlan(style: number, levels: number[]): SendPlan {
  const s = Math.round(style);
  if (s < 0 || s > 4) {
    throw new Error('Rhythm style must be between 0 and 4.');
  }
  const normalized = new Array(11).fill(0).map((_, i) => {
    const v = Math.round(levels[i] ?? 0);
    if (v < 0 || v > 15) {
      throw new Error(`Rhythm level ${i + 1} must be between 0 and 15.`);
    }
    return v;
  });
  const payload = new Uint8Array([16, 0, 1, 2, s, ...normalized]);
  // Fire-and-forget per iPixel-CLI
  return singleWindowPlan('set_rhythm_mode', payload, {
    requiresAck: false,
    summary: `Rhythm style ${s}`,
  });
}

export function setRhythmMode2Plan(style: number, t: number): SendPlan {
  const s = Math.round(style);
  const timeVal = Math.round(t);
  if (s < 0 || s > 1) throw new Error('Rhythm2 style must be 0 or 1.');
  if (timeVal < 0 || timeVal > 7) throw new Error('Rhythm2 speed (t) must be between 0 and 7.');
  const payload = new Uint8Array([6, 0, 0, 2, timeVal, s]);
  return singleWindowPlan('set_rhythm_mode_2', payload, {
    requiresAck: false,
    summary: `Rhythm alt style ${s}, level ${timeVal}`,
  });
}

export function clearRomPlan(): SendPlan {
  return singleWindowPlan('clear', new Uint8Array([4, 0, 3, 0x80]), {
    summary: 'Clear stored ROM',
  });
}

export function deleteSlotPlan(slot: number): SendPlan {
  const n = Math.round(slot);
  if (n < 0 || n > 255) throw new Error('Slot index must be between 0 and 255.');
  return singleWindowPlan('delete_slot', new Uint8Array([7, 0, 2, 1, 1, 0, n]), {
    summary: `Delete slot ${n}`,
  });
}

export function showSlotPlan(slot: number): SendPlan {
  const n = Math.round(slot) & 0xff;
  return singleWindowPlan('show_slot', new Uint8Array([0x07, 0x00, 0x08, 0x80, 0x01, 0x00, n]), {
    summary: `Show slot ${n}`,
  });
}

/**
 * Build a multi-window SendPlan for PNG or GIF bytes.
 * Matches commands/send_image.py `_build_send_plan` byte-for-byte.
 */
export function buildImageSendPlan(
  fileBytes: Uint8Array,
  isGif: boolean,
  saveSlot = 0,
  label?: string
): SendPlan {
  if (fileBytes.length === 0) {
    throw new Error('Image payload is empty.');
  }
  const slot = Math.max(0, Math.min(255, Math.round(saveSlot)));
  const sizeBytes = uint32LE(fileBytes.length);
  const crcBytes = uint32LE(crc32(fileBytes));
  const windows: SendWindow[] = [];
  const windowSize = DEFAULT_WINDOW_SIZE;
  let pos = 0;
  let windowIndex = 0;

  while (pos < fileBytes.length) {
    const windowEnd = Math.min(pos + windowSize, fileBytes.length);
    const chunkPayload = fileBytes.slice(pos, windowEnd);
    const option = windowIndex === 0 ? 0x00 : 0x02;
    const typeByte = isGif ? 0x03 : 0x02;
    const curTail = isGif ? new Uint8Array([0x02, slot]) : new Uint8Array([0x00, slot]);
    const header = concatBytes([
      new Uint8Array([typeByte, 0x00, option]),
      sizeBytes,
      crcBytes,
      curTail,
    ]);
    const frame = concatBytes([header, chunkPayload]);
    const prefix = lenPrefixFor(frame);
    windows.push({
      data: concatBytes([prefix, frame]),
      requiresAck: true,
    });
    windowIndex++;
    pos = windowEnd;
  }

  return {
    id: isGif ? 'send_gif' : 'send_image',
    windows,
    chunkSize: DEFAULT_CHUNK_SIZE,
    windowSize,
    ackPolicy: { ackPerWindow: true, ackFinal: false },
    summary: label ?? `Send ${isGif ? 'GIF' : 'PNG'} (${(fileBytes.length / 1024).toFixed(1)} KB, ${windows.length}w)`,
  };
}

/**
 * Inline color tag parser: e.g. "[#ff0000]Hello[/] World"
 * Matches commands/send_text/color_utils.py.
 */
const COLOR_TOKEN_RE = /\[#([0-9a-fA-F]{6})\]|(\[\/\])/g;

export function parseColoredText(
  rawText: string,
  defaultColor = 'ffffff'
): { cleanText: string; charColors: string[] } {
  const baseColor = normalizeHex(defaultColor);
  const stack: string[] = [baseColor];
  const chars: string[] = [];
  const colors: string[] = [];

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  COLOR_TOKEN_RE.lastIndex = 0;

  while ((match = COLOR_TOKEN_RE.exec(rawText)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (start > lastIdx) {
      const chunk = rawText.slice(lastIdx, start);
      const active = stack[stack.length - 1];
      for (const ch of chunk) {
        chars.push(ch);
        colors.push(active);
      }
    }
    if (match[1] !== undefined) {
      stack.push(match[1].toLowerCase());
    } else if (match[2] !== undefined && stack.length > 1) {
      stack.pop();
    }
    lastIdx = end;
  }

  if (lastIdx < rawText.length) {
    const chunk = rawText.slice(lastIdx);
    const active = stack[stack.length - 1];
    for (const ch of chunk) {
      chars.push(ch);
      colors.push(active);
    }
  }

  return { cleanText: chars.join(''), charColors: colors };
}

export function buildTextProperties(params: {
  animation: TextAnimation;
  speed: number;
  rainbowMode: number;
  colorBytes: [number, number, number];
  bgColorBytes?: [number, number, number] | null;
}): Uint8Array {
  const base = [
    0x00,
    0x01,
    0x01,
    params.animation & 0xff,
    Math.round(params.speed) & 0xff,
    Math.round(params.rainbowMode) & 0xff,
    params.colorBytes[0],
    params.colorBytes[1],
    params.colorBytes[2],
  ];
  if (params.bgColorBytes) {
    return new Uint8Array([
      ...base,
      0x01,
      params.bgColorBytes[0],
      params.bgColorBytes[1],
      params.bgColorBytes[2],
    ]);
  }
  return new Uint8Array([...base, 0x00, 0x00, 0x00, 0x00]);
}

export function encodeCharacterBlock(
  charBytes: Uint8Array,
  textSize: number,
  colorBytes: [number, number, number],
  charWidth: number
): Uint8Array {
  const is32 = textSize >= 32 ? 1 : 0;
  const isWide = charWidth > (is32 ? 16 : 8) ? 1 : 0;
  const opcode = (is32 << 1) | isWide;
  const reversed = reverseBitsOrderBytes(charBytes);
  return concatBytes([
    new Uint8Array([opcode, colorBytes[0], colorBytes[1], colorBytes[2]]),
    reversed,
  ]);
}

export function buildTextSendPlanFromGlyphs(params: {
  glyphs: Array<{ bitmap: Uint8Array; width: number; color: [number, number, number] }>;
  textHeight: number;
  animation: TextAnimation;
  speed: number;
  rainbowMode: number;
  color: string;
  bgColor?: string | null;
  saveSlot?: number;
  deviceWidth?: number;
  deviceHeight?: number;
  label?: string;
}): SendPlan {
  if (params.glyphs.length === 0) {
    throw new Error('Text must contain at least one character.');
  }
  const speed = Math.round(params.speed);
  const rainbowMode = Math.round(params.rainbowMode);
  const saveSlot = Math.max(0, Math.min(255, Math.round(params.saveSlot ?? 0)));

  if (speed < 0 || speed > 100) throw new Error('Speed must be between 0 and 100.');
  if (rainbowMode < 0 || rainbowMode > 9) throw new Error('Rainbow mode must be between 0 and 9.');
  if (
    params.deviceWidth !== undefined &&
    params.deviceHeight !== undefined &&
    (params.deviceWidth !== 32 || params.deviceHeight !== 32) &&
    (params.animation === TextAnimation.SCROLL_UP || params.animation === TextAnimation.SCROLL_DOWN)
  ) {
    throw new Error('Scroll up/down is only supported on 32×32 devices.');
  }

  const colorBytes = parseHexColor(params.color, 'Text color');
  const bgColorBytes = params.bgColor ? parseHexColor(params.bgColor, 'Background color') : null;
  const orderedGlyphs =
    params.animation === TextAnimation.SCROLL_RIGHT ? [...params.glyphs].reverse() : params.glyphs;

  const charBlocks = orderedGlyphs.map((g) =>
    encodeCharacterBlock(g.bitmap, params.textHeight, g.color, g.width)
  );
  const charactersBytes = concatBytes(charBlocks);
  const properties = buildTextProperties({
    animation: params.animation,
    speed,
    rainbowMode,
    colorBytes,
    bgColorBytes,
  });

  const dataPayload = concatBytes([
    new Uint8Array([orderedGlyphs.length & 0xff]),
    properties,
    charactersBytes,
  ]);

  const crcBytes = uint32LE(crc32(dataPayload));
  const sizeBytes = uint32LE(dataPayload.length);
  const windows: SendWindow[] = [];
  const windowSize = DEFAULT_WINDOW_SIZE;
  let pos = 0;
  let windowIndex = 0;

  while (pos < dataPayload.length) {
    const windowEnd = Math.min(pos + windowSize, dataPayload.length);
    const chunkPayload = dataPayload.slice(pos, windowEnd);
    const option = windowIndex === 0 ? 0x00 : 0x02;
    const frameHeader = concatBytes([
      new Uint8Array([0x00, 0x01, option]),
      sizeBytes,
      crcBytes,
      new Uint8Array([0x00, saveSlot]),
    ]);
    const frameContent = concatBytes([frameHeader, chunkPayload]);
    const prefix = lenPrefixFor(frameContent);
    windows.push({
      data: concatBytes([prefix, frameContent]),
      requiresAck: true,
    });
    windowIndex++;
    pos = windowEnd;
  }

  return {
    id: 'send_text',
    windows,
    chunkSize: DEFAULT_CHUNK_SIZE,
    windowSize,
    ackPolicy: { ackPerWindow: true, ackFinal: false },
    summary: params.label ?? `Send text (${orderedGlyphs.length} chars, ${windows.length}w)`,
  };
}
