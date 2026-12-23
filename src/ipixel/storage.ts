/**
 * Lightweight localStorage persistence for user preferences and saved drawings.
 */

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
  lastText: string;
  lastColor: string;
  lastDeviceName: string;
  savedDrawings: SavedDrawing[];
}

export const DEFAULT_PREFS: PersistedPrefs = {
  matrixWidth: 64,
  matrixHeight: 32,
  brightness: 75,
  orientation: 0,
  writeWithResponse: false,
  lastText: 'HELLO IPIXEL',
  lastColor: '#f97316',
  lastDeviceName: '',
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
      savedDrawings: Array.isArray(parsed.savedDrawings) ? parsed.savedDrawings : [],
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
    // Ignore storage quota errors gracefully
  }
}
