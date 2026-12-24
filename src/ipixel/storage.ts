/**
 * Lightweight localStorage persistence for user preferences, saved scenes,
 * active canvas pixels, and last-sent board state for automatic restore on reconnect.
 */

import type { GlassTierPreference } from './perfTier';
import type { BoardSnapshot, SavedScene } from './restore';

const STORAGE_KEY = 'ipixel_controller_state_v1';

export interface SavedDrawing {
  id: string;
  name: string;
  width: number;
  height: number;
  /** Compact base64-encoded PNG data URL */
  dataUrl: string;
  createdAt: number;
}

export interface PersistedPrefs {
  matrixWidth: number;
  matrixHeight: number;
  brightness: number;
  orientation: number;
  writeWithResponse: boolean;
  autoRestore: boolean;
  autoReconnect: boolean;
  syncClockOnConnect: boolean;
  glassTierPref: GlassTierPreference;
  lastText: string;
  lastColor: string;
  lastDeviceName: string;
  lastDeviceId: string;
  clockStyle: number;
  showDate: boolean;
  format24: boolean;
  scoreP1: number;
  scoreP2: number;
  rhythmStyle: number;
  rhythmLevels: number[];
  activeCanvasDataUrl: string;
  lastSnapshot: BoardSnapshot | null;
  savedScenes: SavedScene[];
  savedDrawings: SavedDrawing[];
}

export const DEFAULT_PREFS: PersistedPrefs = {
  matrixWidth: 64,
  matrixHeight: 32,
  brightness: 75,
  orientation: 0,
  writeWithResponse: false,
  autoRestore: true,
  autoReconnect: true,
  syncClockOnConnect: true,
  glassTierPref: 'auto',
  lastText: 'HELLO IPIXEL',
  lastColor: '#ffffff',
  lastDeviceName: '',
  lastDeviceId: '',
  clockStyle: 0,
  showDate: true,
  format24: true,
  scoreP1: 12,
  scoreP2: 8,
  rhythmStyle: 0,
  rhythmLevels: [4, 7, 11, 14, 10, 6, 9, 13, 8, 5, 3],
  activeCanvasDataUrl: '',
  lastSnapshot: null,
  savedScenes: [],
  savedDrawings: [],
};

export function loadPrefs(): PersistedPrefs {
  if (typeof localStorage === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<PersistedPrefs>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      rhythmLevels:
        Array.isArray(parsed.rhythmLevels) && parsed.rhythmLevels.length === 11
          ? parsed.rhythmLevels
          : DEFAULT_PREFS.rhythmLevels,
      glassTierPref:
        parsed.glassTierPref === 'auto' ||
        parsed.glassTierPref === 'ultra' ||
        parsed.glassTierPref === 'balanced' ||
        parsed.glassTierPref === 'lite'
          ? parsed.glassTierPref
          : 'auto',
      savedScenes: Array.isArray(parsed.savedScenes) ? parsed.savedScenes : [],
      savedDrawings: Array.isArray(parsed.savedDrawings) ? parsed.savedDrawings : [],
      lastSnapshot:
        parsed.lastSnapshot && typeof parsed.lastSnapshot === 'object'
          ? parsed.lastSnapshot
          : null,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: PersistedPrefs): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Quota fallback: drop heavy GIF bytes from lastSnapshot so critical settings still persist
    try {
      const lighter: PersistedPrefs = {
        ...prefs,
        lastSnapshot:
          prefs.lastSnapshot?.content.kind === 'gif'
            ? { ...prefs.lastSnapshot, content: { kind: 'none' } }
            : prefs.lastSnapshot,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lighter));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
}
