import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  detectGlassTier,
  isLegacyGpuRenderer,
  parseAndroidVersion,
  parseChromeVersion,
  resolveGlassTier,
} from './perfTier';

test('parseAndroidVersion extracts major and minor Android versions safely', () => {
  assert.equal(
    parseAndroidVersion('Mozilla/5.0 (Linux; Android 9; SM-G950F) AppleWebKit/537.36 Chrome/104.0.5112.97 Mobile Safari/537.36'),
    9
  );
  assert.equal(
    parseAndroidVersion('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/119.0.0.0 Mobile Safari/537.36'),
    10
  );
  assert.equal(
    parseAndroidVersion('Mozilla/5.0 (Linux; Android 8.1.0; Pixel) AppleWebKit/537.36'),
    8.1
  );
  assert.equal(
    parseAndroidVersion('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15'),
    null
  );
});

test('parseChromeVersion reads Chrome and WebView major versions', () => {
  assert.equal(parseChromeVersion('Chrome/103.0.5060.129 Mobile Safari/537.36'), 103);
  assert.equal(parseChromeVersion('Chrome/128.0.0.0 Safari/537.36'), 128);
  assert.equal(parseChromeVersion('Mozilla/5.0 Safari/605.1.15'), null);
});

test('isLegacyGpuRenderer catches budget and older Android GPUs without flagging flagships', () => {
  assert.equal(isLegacyGpuRenderer('Adreno (TM) 506'), true);
  assert.equal(isLegacyGpuRenderer('Adreno (TM) 308'), true);
  assert.equal(isLegacyGpuRenderer('Mali-G52'), true);
  assert.equal(isLegacyGpuRenderer('Mali-T830'), true);
  assert.equal(isLegacyGpuRenderer('PowerVR Rogue GE8320'), true);
  assert.equal(isLegacyGpuRenderer('Adreno (TM) 750'), false);
  assert.equal(isLegacyGpuRenderer('Mali-G715'), false);
  assert.equal(isLegacyGpuRenderer('Apple GPU'), false);
});

test('detectGlassTier selects lite for older Android, old WebView, low RAM, or legacy GPU', () => {
  const a9 = detectGlassTier({
    userAgent: 'Mozilla/5.0 (Linux; Android 9; SM-G950F) AppleWebKit/537.36 Chrome/118.0.0.0 Mobile Safari/537.36',
    deviceMemory: 6,
    hardwareConcurrency: 8,
  });
  assert.equal(a9.tier, 'lite');
  assert.equal(a9.deviceLabel, 'Android 9');

  const oldWv = detectGlassTier({
    userAgent: 'Mozilla/5.0 (Linux; Android 12; Pixel 4) AppleWebKit/537.36 Chrome/96.0.4664.45 Mobile Safari/537.36',
    deviceMemory: 6,
    hardwareConcurrency: 8,
  });
  assert.equal(oldWv.tier, 'lite');

  const legacyGpu = detectGlassTier({
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Redmi) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
    gpuRenderer: 'Adreno (TM) 506',
    deviceMemory: 4,
    hardwareConcurrency: 8,
  });
  assert.equal(legacyGpu.tier, 'lite');
});

test('detectGlassTier selects balanced for Android 11-12 and ultra for capable desktop/flagships', () => {
  const a12 = detectGlassTier({
    userAgent: 'Mozilla/5.0 (Linux; Android 12; Pixel 6) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36',
    deviceMemory: 8,
    hardwareConcurrency: 8,
  });
  assert.equal(a12.tier, 'balanced');

  const desktop = detectGlassTier({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36',
    deviceMemory: 8,
    hardwareConcurrency: 8,
  });
  assert.equal(desktop.tier, 'ultra');
  assert.equal(resolveGlassTier('lite', desktop), 'lite');
  assert.equal(resolveGlassTier('auto', a12), 'balanced');
});
