/**
 * Adaptive Liquid Glass performance tier detection.
 *
 * Detects older Android OS versions, legacy Android System WebView / Chrome versions,
 * low-RAM or low-core hardware, and budget mobile GPUs so the app can render
 * visually identical clear optical glass with zero GPU jank.
 *
 * Detection logic is completely pure and DOM-free so every rule is unit-testable in Node.
 */

export type GlassTier = 'ultra' | 'balanced' | 'lite';
export type GlassTierPreference = 'auto' | GlassTier;

export interface DeviceSignals {
  userAgent: string;
  deviceMemory?: number;
  hardwareConcurrency?: number;
  devicePixelRatio?: number;
  reducedMotion?: boolean;
  reducedTransparency?: boolean;
  gpuRenderer?: string;
}

export interface GlassTierDetection {
  tier: GlassTier;
  androidVersion: number | null;
  chromeVersion: number | null;
  isLegacyGpu: boolean;
  /** Short device badge, e.g. "Android 9" or "Android 13" or "Desktop" */
  deviceLabel: string;
  /** Human-readable explanation of why this tier was selected */
  reason: string;
}

/** Parse major Android OS version from a browser or WebView user-agent string. */
export function parseAndroidVersion(userAgent: string): number | null {
  const match = userAgent.match(/Android\s+(\d+(?:\.\d+)?)/i);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Parse major Chrome / Android System WebView version from a user-agent string. */
export function parseChromeVersion(userAgent: string): number | null {
  const match = userAgent.match(/(?:Chrome|CriOS)\/(\d+)/i);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Identify older or budget mobile GPUs where stacked backdrop-filter blurs
 * and SVG feDisplacementMap filters cause severe frame drops or WebView stalls.
 */
export function isLegacyGpuRenderer(renderer?: string): boolean {
  if (!renderer) return false;
  const r = renderer.toLowerCase();
  if (/adreno\s*\(tm\)\s*[234]\d\d/.test(r)) return true;
  if (/adreno\s*\(tm\)\s*50\d/.test(r)) return true;
  if (/adreno\s*\(tm\)\s*51[0-2]/.test(r)) return true;
  if (/mali-4\d\d/.test(r)) return true;
  if (/mali-t[678]\d\d/.test(r)) return true;
  if (/mali-g31|mali-g51|mali-g52/.test(r)) return true;
  if (/powervr.*(sgx|ge8\d\d\d|gm9\d\d\d)/.test(r)) return true;
  if (/vivante|videocore|tegra|swiftshader/.test(r)) return true;
  return false;
}

/** Compute the recommended Liquid Glass rendering tier from device signals. */
export function detectGlassTier(signals: DeviceSignals): GlassTierDetection {
  const ua = signals.userAgent || '';
  const androidVersion = parseAndroidVersion(ua);
  const chromeVersion = parseChromeVersion(ua);
  const isLegacyGpu = isLegacyGpuRenderer(signals.gpuRenderer);
  const isIos = /iPhone|iPad|iPod/i.test(ua);

  const deviceLabel =
    androidVersion !== null
      ? `Android ${Number.isInteger(androidVersion) ? androidVersion : androidVersion.toFixed(1)}`
      : isIos
        ? 'iOS'
        : 'Desktop';

  if (signals.reducedTransparency) {
    return {
      tier: 'lite',
      androidVersion,
      chromeVersion,
      isLegacyGpu,
      deviceLabel,
      reason: 'Reduced transparency system setting',
    };
  }

  // Android 10 and older: disable live backdrop-filter & SVG refraction for locked 60fps
  if (androidVersion !== null && androidVersion <= 10) {
    return {
      tier: 'lite',
      androidVersion,
      chromeVersion,
      isLegacyGpu,
      deviceLabel,
      reason: `${deviceLabel} — optical fast glass enabled`,
    };
  }

  // Older Android WebView / Chrome builds (< 105) stall on stacked backdrop-filter
  if (androidVersion !== null && chromeVersion !== null && chromeVersion < 105) {
    return {
      tier: 'lite',
      androidVersion,
      chromeVersion,
      isLegacyGpu,
      deviceLabel,
      reason: `Older WebView (Chrome ${chromeVersion})`,
    };
  }

  if (isLegacyGpu) {
    return {
      tier: 'lite',
      androidVersion,
      chromeVersion,
      isLegacyGpu,
      deviceLabel,
      reason: 'Entry-level mobile GPU detected',
    };
  }

  if (typeof signals.deviceMemory === 'number' && signals.deviceMemory <= 3) {
    return {
      tier: 'lite',
      androidVersion,
      chromeVersion,
      isLegacyGpu,
      deviceLabel,
      reason: `Low device memory (${signals.deviceMemory} GB)`,
    };
  }

  // Android 11–12 or mid-range memory/CPU: keep micro-blur on main panels only, skip nested blurs & SVG displacement
  if (androidVersion !== null && androidVersion <= 12) {
    return {
      tier: 'balanced',
      androidVersion,
      chromeVersion,
      isLegacyGpu,
      deviceLabel,
      reason: `${deviceLabel} — balanced optical glass`,
    };
  }

  if (typeof signals.deviceMemory === 'number' && signals.deviceMemory <= 4) {
    return {
      tier: 'balanced',
      androidVersion,
      chromeVersion,
      isLegacyGpu,
      deviceLabel,
      reason: `Mid-range memory (${signals.deviceMemory} GB)`,
    };
  }

  if (typeof signals.hardwareConcurrency === 'number' && signals.hardwareConcurrency <= 4) {
    return {
      tier: 'balanced',
      androidVersion,
      chromeVersion,
      isLegacyGpu,
      deviceLabel,
      reason: `${signals.hardwareConcurrency} CPU cores`,
    };
  }

  if (signals.reducedMotion) {
    return {
      tier: 'balanced',
      androidVersion,
      chromeVersion,
      isLegacyGpu,
      deviceLabel,
      reason: 'Reduced motion preference',
    };
  }

  // Android 13+ with high DPI still benefits from balanced mode if WebView is mid-tier
  if (
    androidVersion !== null &&
    typeof signals.devicePixelRatio === 'number' &&
    signals.devicePixelRatio >= 3 &&
    typeof signals.deviceMemory !== 'number'
  ) {
    return {
      tier: 'balanced',
      androidVersion,
      chromeVersion,
      isLegacyGpu,
      deviceLabel,
      reason: `${deviceLabel} high-DPI WebView`,
    };
  }

  return {
    tier: 'ultra',
    androidVersion,
    chromeVersion,
    isLegacyGpu,
    deviceLabel,
    reason: 'Full live optical refraction',
  };
}

export function resolveGlassTier(
  preference: GlassTierPreference,
  detection: GlassTierDetection
): GlassTier {
  return preference === 'auto' ? detection.tier : preference;
}

export function describeGlassTier(tier: GlassTier): string {
  switch (tier) {
    case 'lite':
      return 'Zero-blur optical specular glass — identical clear look, fastest 60fps on older Android phones.';
    case 'balanced':
      return 'Micro-blur on main panels only with zero nested blurs or resting SVG filters.';
    case 'ultra':
      return 'Full live backdrop blur and curved-edge SVG refraction on capable GPUs.';
  }
}

export function getGlassTierLabel(tier: GlassTier): string {
  switch (tier) {
    case 'lite':
      return 'Lite';
    case 'balanced':
      return 'Balanced';
    case 'ultra':
      return 'Full';
  }
}

let cachedGpuRenderer: string | undefined;
let probedGpu = false;
let cachedDetection: GlassTierDetection | null = null;

function readGpuRendererSafe(): string | undefined {
  if (probedGpu) return cachedGpuRenderer;
  probedGpu = true;
  if (typeof document === 'undefined') return undefined;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl', { powerPreference: 'low-power' }) as WebGLRenderingContext | null) ??
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return undefined;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const val = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof val === 'string') cachedGpuRenderer = val;
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    // WebGL unavailable or blocked
  }
  return cachedGpuRenderer;
}

export function readBrowserSignals(options?: { probeGpu?: boolean }): DeviceSignals {
  if (typeof navigator === 'undefined') {
    return { userAgent: '' };
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    hardwareConcurrency?: number;
  };
  const ua = nav.userAgent || '';
  const deviceMemory = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined;
  const hardwareConcurrency =
    typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined;
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reducedTransparency =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-transparency: reduce)').matches;

  // Avoid creating a synchronous WebGL context on boot when UA/memory/CPU already classify the device
  const androidVersion = parseAndroidVersion(ua);
  const chromeVersion = parseChromeVersion(ua);
  const alreadyClassified =
    reducedTransparency ||
    (androidVersion !== null && androidVersion <= 12) ||
    (androidVersion !== null && chromeVersion !== null && chromeVersion < 105) ||
    (typeof deviceMemory === 'number' && deviceMemory <= 4) ||
    (typeof hardwareConcurrency === 'number' && hardwareConcurrency <= 4);

  const shouldProbeGpu = options?.probeGpu === true || (!alreadyClassified && options?.probeGpu !== false);

  return {
    userAgent: ua,
    deviceMemory,
    hardwareConcurrency,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : undefined,
    reducedMotion,
    reducedTransparency,
    gpuRenderer: shouldProbeGpu ? readGpuRendererSafe() : cachedGpuRenderer,
  };
}

/**
 * Cached single-shot detection so startup runs hardware checks at most once
 * and never triggers a synchronous WebGL stall on older Android devices.
 */
export function getCachedGlassDetection(): GlassTierDetection {
  if (cachedDetection) return cachedDetection;
  // Never synchronously spin up WebGL during initial boot paint
  cachedDetection = detectGlassTier(readBrowserSignals({ probeGpu: false }));
  return cachedDetection;
}

/** Optional idle refinement to detect legacy GPUs on newer Android devices without blocking boot. */
export function refineGlassDetectionIdle(
  onUpdate: (next: GlassTierDetection) => void
): () => void {
  if (typeof window === 'undefined' || probedGpu) return () => {};
  const base = getCachedGlassDetection();
  if (base.tier === 'lite') return () => {};
  const run = () => {
    const refined = detectGlassTier(readBrowserSignals({ probeGpu: true }));
    cachedDetection = refined;
    if (refined.tier !== base.tier || refined.reason !== base.reason) {
      onUpdate(refined);
    }
  };
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(run, { timeout: 2000 });
    return () => win.cancelIdleCallback?.(id);
  }
  const t = window.setTimeout(run, 1200);
  return () => window.clearTimeout(t);
}

/**
 * Apply the resolved glass tier to `<html>` immediately and sync `@zakisheriff/liquid-glass`
 * internal refraction quality so there is zero flash of heavy filters.
 */
export function applyGlassTierToDocument(
  tier: GlassTier,
  setLibraryQuality?: (quality: 'high' | 'low') => void
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (root.getAttribute('data-glass-tier') !== tier) {
    root.setAttribute('data-glass-tier', tier);
  }
  const libQuality: 'high' | 'low' = tier === 'ultra' ? 'high' : 'low';
  if (root.getAttribute('data-lg-quality') !== libQuality) {
    root.setAttribute('data-lg-quality', libQuality);
  }
  setLibraryQuality?.(libQuality);
}
