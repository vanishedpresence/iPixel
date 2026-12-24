import assert from 'node:assert/strict';
import test from 'node:test';
import {
  base64ToBytes,
  buildBaseHardwareRestorePlans,
  buildWorkspaceBackup,
  bytesToBase64,
  describeSnapshot,
  formatRelativeTime,
  parseWorkspaceBackup,
  type BoardSnapshot,
} from './restore';
import { TextAnimation } from './constants';

const baseSnapshot: BoardSnapshot = {
  version: 1,
  updatedAt: 1_700_000_000_000,
  powerOn: true,
  brightness: 82,
  orientation: 2,
  funMode: false,
  matrixWidth: 64,
  matrixHeight: 32,
  content: {
    kind: 'text',
    text: 'STREAM LIVE',
    color: '#ffffff',
    bgColor: null,
    animation: TextAnimation.SCROLL_LEFT,
    speed: 70,
    rainbowMode: 0,
    saveSlot: 0,
  },
};

test('describeSnapshot formats concise summaries for every board mode', () => {
  assert.equal(describeSnapshot(null), 'No board state saved yet');
  assert.equal(describeSnapshot(baseSnapshot), 'Text "STREAM LIVE" · 82% · 180°');
  assert.equal(
    describeSnapshot({
      ...baseSnapshot,
      content: { kind: 'clock', style: 1, showDate: true, format24: true },
    }),
    'Clock (Style 2) · 82% · 180°'
  );
  assert.equal(
    describeSnapshot({
      ...baseSnapshot,
      powerOn: false,
      content: { kind: 'image', dataUrl: 'data:image/png;base64,AA==', width: 64, height: 32, saveSlot: 0 },
    }),
    'Image (64×32) · Off · 180°'
  );
  assert.equal(
    describeSnapshot({
      ...baseSnapshot,
      content: { kind: 'scoreboard', scoreP1: 12, scoreP2: 9 },
    }),
    'Score 12–9 · 82% · 180°'
  );
});

test('buildBaseHardwareRestorePlans orders power, orientation, brightness, clock sync, and fun mode properly', () => {
  const fixedDate = new Date(2026, 11, 24, 14, 30, 0);

  const onPlans = buildBaseHardwareRestorePlans({ ...baseSnapshot, funMode: true }, true, fixedDate);
  assert.deepEqual(
    onPlans.before.map((p) => p.id),
    ['set_power', 'set_orientation', 'set_brightness', 'set_time']
  );
  assert.deepEqual(
    onPlans.after.map((p) => p.id),
    ['set_fun_mode']
  );

  const offPlans = buildBaseHardwareRestorePlans({ ...baseSnapshot, powerOn: false }, false, fixedDate);
  assert.deepEqual(
    offPlans.before.map((p) => p.id),
    ['set_orientation', 'set_brightness']
  );
  assert.deepEqual(
    offPlans.after.map((p) => p.id),
    ['set_power']
  );
});

test('bytesToBase64 and base64ToBytes round-trip arbitrary binary payloads', () => {
  const input = new Uint8Array([0, 1, 2, 127, 128, 200, 254, 255, 71, 73, 70, 56, 57, 97]);
  const encoded = bytesToBase64(input);
  const decoded = base64ToBytes(encoded);
  assert.deepEqual(Array.from(decoded), Array.from(input));
});

test('workspace backup exports and validates safely', () => {
  const json = buildWorkspaceBackup({
    lastSnapshot: baseSnapshot,
    savedScenes: [{ id: 's1', name: 'Live', createdAt: 100, snapshot: baseSnapshot }],
    savedDrawings: [],
    settings: {
      matrixWidth: 64,
      matrixHeight: 32,
      brightness: 82,
      orientation: 2,
      writeWithResponse: false,
      autoRestore: true,
      autoReconnect: true,
      syncClockOnConnect: true,
    },
  });
  const parsed = parseWorkspaceBackup(json);
  assert.equal(parsed.app, 'ipixel-controller');
  assert.equal(parsed.savedScenes.length, 1);
  assert.equal(parsed.savedScenes[0].name, 'Live');
  assert.equal(parsed.lastSnapshot?.brightness, 82);

  assert.throws(() => parseWorkspaceBackup('{bad'), /valid JSON/);
  assert.throws(() => parseWorkspaceBackup('{"app":"other","version":1}'), /Unsupported/);
});

test('formatRelativeTime prints clean short durations', () => {
  const now = 1_000_000;
  assert.equal(formatRelativeTime(now - 5_000, now), 'Just now');
  assert.equal(formatRelativeTime(now - 42_000, now), '42s ago');
  assert.equal(formatRelativeTime(now - 180_000, now), '3m ago');
  assert.equal(formatRelativeTime(now - 7_200_000, now), '2h ago');
});
