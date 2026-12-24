/**
 * Pure, deterministic board state snapshot, auto-restore sequence builder,
 * base64 helpers, and workspace backup validation.
 * Zero DOM dependencies so every function is unit-testable in Node.
 */

import type { TextAnimation } from './constants';
import {
  setBrightnessPlan,
  setFunModePlan,
  setOrientationPlan,
  setPowerPlan,
  setTimePlan,
  type SendPlan,
} from './protocol';

export const MAX_PERSISTED_GIF_BYTES = 120 * 1024; // ~160 KB base64, safe for localStorage

export type BoardContentState =
  | {
      kind: 'text';
      text: string;
      color: string;
      bgColor: string | null;
      animation: TextAnimation;
      speed: number;
      rainbowMode: number;
      saveSlot: number;
    }
  | {
      kind: 'image';
      /** 24-bit RGB PNG data URL */
      dataUrl: string;
      width: number;
      height: number;
      saveSlot: number;
    }
  | {
      kind: 'gif';
      /** Single-palette GIF89a bytes encoded as base64 */
      base64: string;
      width: number;
      height: number;
      saveSlot: number;
    }
  | {
      kind: 'clock';
      style: number;
      showDate: boolean;
      format24: boolean;
    }
  | {
      kind: 'scoreboard';
      scoreP1: number;
      scoreP2: number;
    }
  | {
      kind: 'rhythm';
      style: number;
      levels: number[];
    }
  | {
      kind: 'rhythm2';
      style: number;
      speed: number;
    }
  | {
      kind: 'slot';
      slot: number;
    }
  | {
      kind: 'none';
    };

export interface BoardSnapshot {
  version: 1;
  updatedAt: number;
  powerOn: boolean;
  brightness: number;
  orientation: number;
  funMode: boolean;
  matrixWidth: number;
  matrixHeight: number;
  content: BoardContentState;
}

export interface SavedScene {
  id: string;
  name: string;
  createdAt: number;
  snapshot: BoardSnapshot;
}

export interface WorkspaceBackup {
  app: 'ipixel-controller';
  version: 1;
  exportedAt: number;
  lastSnapshot: BoardSnapshot | null;
  savedScenes: SavedScene[];
  savedDrawings: Array<{
    id: string;
    name: string;
    width: number;
    height: number;
    dataUrl: string;
    createdAt: number;
  }>;
  settings?: {
    matrixWidth: number;
    matrixHeight: number;
    brightness: number;
    orientation: number;
    writeWithResponse: boolean;
    autoRestore: boolean;
    autoReconnect: boolean;
    syncClockOnConnect: boolean;
  };
}

/** Human-readable single-line summary of what will be restored on reconnect. */
export function describeSnapshot(snapshot: BoardSnapshot | null): string {
  if (!snapshot) return 'No board state saved yet';
  const hw = `${snapshot.powerOn ? `${snapshot.brightness}%` : 'Off'} · ${snapshot.orientation * 90}°`;
  const c = snapshot.content;
  switch (c.kind) {
    case 'text': {
      const snippet = c.text.trim().slice(0, 18) || 'Text';
      return `Text "${snippet}" · ${hw}`;
    }
    case 'image':
      return `Image (${c.width}×${c.height}) · ${hw}`;
    case 'gif':
      return `Animated GIF (${c.width}×${c.height}) · ${hw}`;
    case 'clock':
      return `Clock (Style ${c.style + 1}) · ${hw}`;
    case 'scoreboard':
      return `Score ${c.scoreP1}–${c.scoreP2} · ${hw}`;
    case 'rhythm':
      return `Equalizer (Style ${c.style + 1}) · ${hw}`;
    case 'rhythm2':
      return `Alt EQ (Style ${c.style}) · ${hw}`;
    case 'slot':
      return `ROM Slot ${c.slot} · ${hw}`;
    case 'none':
    default:
      return `${snapshot.matrixWidth}×${snapshot.matrixHeight} · ${hw}`;
  }
}

/** Relative time label for last saved state. */
export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

/**
 * Build the ordered hardware restore frames sent before and after content:
 * - When powered ON: power on -> orientation -> brightness -> optional clock sync
 * - When powered OFF: orientation -> brightness -> optional clock sync -> power off
 * Returning `before` and `after` lets the caller safely insert the async content plan in between.
 */
export function buildBaseHardwareRestorePlans(
  snapshot: BoardSnapshot,
  syncClock: boolean,
  nowDate?: Date
): { before: SendPlan[]; after: SendPlan[] } {
  const before: SendPlan[] = [];
  const after: SendPlan[] = [];

  if (snapshot.powerOn) {
    before.push(setPowerPlan(true));
    before.push(setOrientationPlan(snapshot.orientation));
    before.push(setBrightnessPlan(snapshot.brightness));
    if (syncClock) {
      before.push(setTimePlan(nowDate?.getHours(), nowDate?.getMinutes(), nowDate?.getSeconds()));
    }
    if (snapshot.funMode) {
      after.push(setFunModePlan(true));
    }
  } else {
    before.push(setOrientationPlan(snapshot.orientation));
    before.push(setBrightnessPlan(snapshot.brightness));
    if (syncClock) {
      before.push(setTimePlan(nowDate?.getHours(), nowDate?.getMinutes(), nowDate?.getSeconds()));
    }
    after.push(setPowerPlan(false));
  }

  return { before, after };
}

/** Convert raw bytes to base64 safely in both browsers and Node. */
export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }
  return Buffer.from(bytes).toString('base64');
}

/** Decode base64 to Uint8Array safely in both browsers and Node. */
export function base64ToBytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

export function buildWorkspaceBackup(input: {
  lastSnapshot: BoardSnapshot | null;
  savedScenes: SavedScene[];
  savedDrawings: WorkspaceBackup['savedDrawings'];
  settings: WorkspaceBackup['settings'];
}): string {
  const payload: WorkspaceBackup = {
    app: 'ipixel-controller',
    version: 1,
    exportedAt: Date.now(),
    lastSnapshot: input.lastSnapshot,
    savedScenes: input.savedScenes,
    savedDrawings: input.savedDrawings,
    settings: input.settings,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackup(rawJson: string): WorkspaceBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file has invalid format.');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'ipixel-controller' || obj.version !== 1) {
    throw new Error('Unsupported backup file version.');
  }
  const savedScenes = Array.isArray(obj.savedScenes)
    ? (obj.savedScenes as SavedScene[]).filter(
        (s) => s && typeof s.id === 'string' && typeof s.name === 'string' && s.snapshot && typeof s.snapshot === 'object'
      )
    : [];
  const savedDrawings = Array.isArray(obj.savedDrawings)
    ? (obj.savedDrawings as WorkspaceBackup['savedDrawings']).filter(
        (d) => d && typeof d.id === 'string' && typeof d.dataUrl === 'string'
      )
    : [];
  const lastSnapshot =
    obj.lastSnapshot && typeof obj.lastSnapshot === 'object'
      ? (obj.lastSnapshot as BoardSnapshot)
      : null;

  return {
    app: 'ipixel-controller',
    version: 1,
    exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
    lastSnapshot,
    savedScenes,
    savedDrawings,
    settings: obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as WorkspaceBackup['settings'])
      : undefined,
  };
}
