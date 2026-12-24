import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  Bluetooth,
  CheckCircle2,
  Clock,
  Info,
  Paintbrush,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sun,
  Type,
  Unplug,
} from 'lucide-react';
import {
  GlassButton,
  GlassCard,
  GlassNav,
  GlassSegmented,
  GlassSlider,
  GlassSwitch,
  setGlassQuality,
} from '@zakisheriff/liquid-glass';
import {
  detectAvailableTransport,
  IPixelBleSession,
  type CommandLogEntry,
  type DiscoveredDevice,
} from './ipixel/bleTransport';
import {
  buildTextSendPlan,
  generateRandhashRgba,
  isAnimatedGifFile,
  processImageFileToMatrix,
  processImageFileWithCrop,
  renderRgbaToPngBytes,
  type FitMode,
  type ScaleQuality,
} from './ipixel/bitmapFont';
import {
  flipRgbaHorizontal,
  flipRgbaVertical,
  floodFillRgba,
  invertRgba,
  shiftRgba,
  type CropParams,
} from './ipixel/canvasOps';
import { buildDirectPixelPaintPlans } from './ipixel/encoders';
import { ORIENTATION_OPTIONS, TextAnimation, TimerAction } from './ipixel/constants';
import { parseHexColor } from './ipixel/crc32';
import { createEmptyRgba, stampSpriteToRgba, STARTER_SPRITES, type PixelSprite } from './ipixel/presets';
import {
  buildImageSendPlan,
  clearRomPlan,
  deleteSlotPlan,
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
  type DeviceInfo,
  type SendPlan,
} from './ipixel/protocol';
import {
  base64ToBytes,
  buildBaseHardwareRestorePlans,
  buildWorkspaceBackup,
  bytesToBase64,
  MAX_PERSISTED_GIF_BYTES,
  parseWorkspaceBackup,
  type BoardContentState,
  type BoardSnapshot,
  type SavedScene,
} from './ipixel/restore';
import {
  applyGlassTierToDocument,
  getCachedGlassDetection,
  refineGlassDetectionIdle,
  resolveGlassTier,
  type GlassTierPreference,
} from './ipixel/perfTier';
import { loadPrefs, savePrefs, type SavedDrawing } from './ipixel/storage';
import { ClockTab } from './components/ClockTab';
import { ConnectModal } from './components/ConnectModal';
import { DeviceTab } from './components/DeviceTab';
import { DrawTab, type DrawTool, type SendMethod } from './components/DrawTab';
import { ImageCropModal } from './components/ImageCropModal';
import { MatrixPreview, type PreviewMode } from './components/MatrixPreview';
import { ModesTab } from './components/ModesTab';
import { ScenesBar } from './components/ScenesBar';
import { TextTab } from './components/TextTab';

type AppTab = 'text' | 'draw' | 'clock' | 'modes' | 'device';

const NAV_TABS: Array<{ id: AppTab; label: string; icon: typeof Type }> = [
  { id: 'text', label: 'Text', icon: Type },
  { id: 'draw', label: 'Draw', icon: Paintbrush },
  { id: 'clock', label: 'Clock', icon: Clock },
  { id: 'modes', label: 'Modes', icon: AudioLines },
  { id: 'device', label: 'Device', icon: SlidersHorizontal },
];

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const transportCaps = useMemo(() => detectAvailableTransport(), []);
  const sessionRef = useRef<IPixelBleSession | null>(null);
  if (!sessionRef.current) {
    sessionRef.current = new IPixelBleSession();
  }

  const [activeTab, setActiveTab] = useState<AppTab>('text');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('text');

  // Connection state
  const [connectOpen, setConnectOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [lastDeviceName, setLastDeviceName] = useState(initialPrefs.lastDeviceName);
  const [lastDeviceId, setLastDeviceId] = useState(initialPrefs.lastDeviceId);
  const [writeWithResponse, setWriteWithResponse] = useState(initialPrefs.writeWithResponse);
  const [autoRestore, setAutoRestore] = useState(initialPrefs.autoRestore);
  const [autoReconnect, setAutoReconnect] = useState(initialPrefs.autoReconnect);
  const [syncClockOnConnect, setSyncClockOnConnect] = useState(initialPrefs.syncClockOnConnect);
  const [glassTierPref, setGlassTierPref] = useState<GlassTierPreference>(initialPrefs.glassTierPref);
  const [glassDetection, setGlassDetection] = useState(() => getCachedGlassDetection());
  const activeGlassTier = resolveGlassTier(glassTierPref, glassDetection);
  const [reconnecting, setReconnecting] = useState(false);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [restoring, setRestoring] = useState(false);

  // Matrix hardware settings
  const [matrixWidth, setMatrixWidth] = useState(initialPrefs.matrixWidth);
  const [matrixHeight, setMatrixHeight] = useState(initialPrefs.matrixHeight);
  const [powerOn, setPowerOn] = useState(true);
  const [brightness, setBrightness] = useState(initialPrefs.brightness);
  const [orientation, setOrientation] = useState(initialPrefs.orientation);
  const [funMode, setFunMode] = useState(false);

  // Text tab state
  const [text, setText] = useState(initialPrefs.lastText);
  const [textColor, setTextColor] = useState(initialPrefs.lastColor);
  const [textBgColor, setTextBgColor] = useState<string | null>(null);
  const [textAnimation, setTextAnimation] = useState<TextAnimation>(TextAnimation.SCROLL_LEFT);
  const [textSpeed, setTextSpeed] = useState(72);
  const [rainbowMode, setRainbowMode] = useState(0);
  const [textSaveSlot, setTextSaveSlot] = useState(0);

  // Draw tab state
  const [drawTool, setDrawTool] = useState<DrawTool>('brush');
  const [brushColor, setBrushColor] = useState('#ffffff');
  const [liveSync, setLiveSync] = useState(false);
  const [fitMode, setFitMode] = useState<FitMode>('crop');
  const [scaleQuality, setScaleQuality] = useState<ScaleQuality>('smooth');
  const [sendMethod, setSendMethod] = useState<SendMethod>('image');
  const [imgBrightness, setImgBrightness] = useState(0);
  const [imgContrast, setImgContrast] = useState(0);
  const [imageSaveSlot, setImageSaveSlot] = useState(0);
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number } | null>(null);
  const [imageRgba, setImageRgba] = useState<Uint8ClampedArray>(() =>
    stampSpriteToRgba(STARTER_SPRITES[0], initialPrefs.matrixWidth, initialPrefs.matrixHeight)
  );
  const [undoStack, setUndoStack] = useState<Uint8ClampedArray[]>([]);
  const [redoStack, setRedoStack] = useState<Uint8ClampedArray[]>([]);
  const [imageVersion, setImageVersion] = useState(0);
  const [lastUploadedFile, setLastUploadedFile] = useState<File | null>(null);
  const [lastCropParams, setLastCropParams] = useState<CropParams | null>(null);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [lastUploadedGif, setLastUploadedGif] = useState<Uint8Array | null>(null);
  const [imageReport, setImageReport] = useState<string | null>(null);
  const [sendProgress, setSendProgress] = useState<string | null>(null);
  const [savedDrawings, setSavedDrawings] = useState<SavedDrawing[]>(initialPrefs.savedDrawings);
  const [activeCanvasDataUrl, setActiveCanvasDataUrl] = useState(initialPrefs.activeCanvasDataUrl);
  const [lastSnapshot, setLastSnapshot] = useState<BoardSnapshot | null>(initialPrefs.lastSnapshot);
  const [savedScenes, setSavedScenes] = useState<SavedScene[]>(initialPrefs.savedScenes);
  const reprocessSeqRef = useRef(0);
  const imageRgbaRef = useRef(imageRgba);
  imageRgbaRef.current = imageRgba;
  const imageVersionRef = useRef(imageVersion);
  imageVersionRef.current = imageVersion;

  // Clock & Scoreboard state
  const [clockStyle, setClockStyle] = useState(initialPrefs.clockStyle);
  const [showDate, setShowDate] = useState(initialPrefs.showDate);
  const [format24, setFormat24] = useState(initialPrefs.format24);
  const [scoreP1, setScoreP1] = useState(initialPrefs.scoreP1);
  const [scoreP2, setScoreP2] = useState(initialPrefs.scoreP2);

  // Rhythm & slots state
  const [rhythmStyle, setRhythmStyle] = useState(initialPrefs.rhythmStyle);
  const [rhythmLevels, setRhythmLevels] = useState<number[]>(initialPrefs.rhythmLevels);
  const [slotInput, setSlotInput] = useState(1);

  // Activity feedback
  const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<CommandLogEntry[]>([]);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' | 'info' } | null>(null);

  const showNotice = useCallback((textMsg: string, tone: 'ok' | 'err' | 'info' = 'ok') => {
    setNotice({ text: textMsg, tone });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3200);
    return () => clearTimeout(t);
  }, [notice]);

  // Live refs so async reconnect/restore callbacks never read stale state
  const lastSnapshotRef = useRef(lastSnapshot);
  lastSnapshotRef.current = lastSnapshot;
  const lastDeviceIdRef = useRef(lastDeviceId);
  lastDeviceIdRef.current = lastDeviceId;
  const lastDeviceNameRef = useRef(lastDeviceName);
  lastDeviceNameRef.current = lastDeviceName;
  const autoRestoreRef = useRef(autoRestore);
  autoRestoreRef.current = autoRestore;
  const autoReconnectRef = useRef(autoReconnect);
  autoReconnectRef.current = autoReconnect;
  const syncClockRef = useRef(syncClockOnConnect);
  syncClockRef.current = syncClockOnConnect;
  const powerOnRef = useRef(powerOn);
  powerOnRef.current = powerOn;
  const brightnessRef = useRef(brightness);
  brightnessRef.current = brightness;
  const orientationRef = useRef(orientation);
  orientationRef.current = orientation;
  const funModeRef = useRef(funMode);
  funModeRef.current = funMode;
  const matrixWidthRef = useRef(matrixWidth);
  matrixWidthRef.current = matrixWidth;
  const matrixHeightRef = useRef(matrixHeight);
  matrixHeightRef.current = matrixHeight;
  const reconnectCancelRef = useRef(false);
  const reconnectRunningRef = useRef(false);
  const startAutoReconnectRef = useRef<() => void>(() => {});
  const restoreBoardSnapshotRef = useRef<
    (snapshot: BoardSnapshot, options?: { syncClock?: boolean; syncUi?: boolean; silent?: boolean }) => Promise<boolean>
  >(async () => false);

  const stopAutoReconnect = useCallback(() => {
    reconnectCancelRef.current = true;
    reconnectRunningRef.current = false;
    setReconnecting(false);
    setReconnectAttempt(0);
  }, []);

  useEffect(() => {
    const session = sessionRef.current;
    if (!session) return;
    session.setOnDisconnect((unexpected) => {
      setConnected(false);
      setDeviceName(null);
      setDeviceInfo(null);
      if (unexpected && autoReconnectRef.current && (lastDeviceIdRef.current || lastDeviceNameRef.current)) {
        showNotice('Board disconnected — watching to reconnect & restore…', 'info');
        startAutoReconnectRef.current();
      } else {
        showNotice('Bluetooth device disconnected.', 'err');
      }
    });
    return () => {
      reconnectCancelRef.current = true;
      session.setOnDisconnect(null);
    };
  }, [showNotice]);

  useEffect(() => {
    sessionRef.current?.setWriteWithResponse(writeWithResponse);
  }, [writeWithResponse]);

  // Restore saved active canvas pixels across reloads / APK restarts
  useEffect(() => {
    const dataUrl = initialPrefs.activeCanvasDataUrl;
    if (!dataUrl || typeof Image === 'undefined') return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled || imageVersionRef.current > 0) return;
      const w = initialPrefs.matrixWidth;
      const h = initialPrefs.matrixHeight;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      setImageRgba(new Uint8ClampedArray(imgData.data));
      setImageVersion((v) => v + 1);
    };
    img.src = dataUrl;
    return () => {
      cancelled = true;
    };
  }, [initialPrefs.activeCanvasDataUrl, initialPrefs.matrixHeight, initialPrefs.matrixWidth]);

  // Encode active canvas to a compact PNG data URL when edited
  useEffect(() => {
    if (imageVersion === 0) return;
    let cancelled = false;
    const t = setTimeout(() => {
      renderRgbaToPngBytes(matrixWidthRef.current, matrixHeightRef.current, imageRgbaRef.current)
        .then((png) => {
          if (cancelled) return;
          setActiveCanvasDataUrl(`data:image/png;base64,${bytesToBase64(png)}`);
        })
        .catch(() => {});
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [imageVersion]);

  // Keep <html data-glass-tier> and @zakisheriff/liquid-glass quality in sync
  useEffect(() => {
    applyGlassTierToDocument(activeGlassTier, setGlassQuality);
  }, [activeGlassTier]);

  // Smoothly dismiss pure-HTML boot splash once first React paint completes, then lazily refine GPU check
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let removeTimer = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const splash = document.getElementById('ipx-splash');
        if (splash) {
          splash.classList.add('ipx-splash--hide');
          removeTimer = window.setTimeout(() => splash.remove(), 340);
        }
      });
    });
    const cancelRefine = refineGlassDetectionIdle((next) => setGlassDetection(next));
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (removeTimer) window.clearTimeout(removeTimer);
      cancelRefine();
    };
  }, []);

  // Persist prefs, active canvas, last-sent board state, and saved scenes
  useEffect(() => {
    savePrefs({
      matrixWidth,
      matrixHeight,
      brightness,
      orientation,
      writeWithResponse,
      autoRestore,
      autoReconnect,
      syncClockOnConnect,
      glassTierPref,
      lastText: text,
      lastColor: textColor,
      lastDeviceName,
      lastDeviceId,
      clockStyle,
      showDate,
      format24,
      scoreP1,
      scoreP2,
      rhythmStyle,
      rhythmLevels,
      activeCanvasDataUrl,
      lastSnapshot,
      savedScenes,
      savedDrawings,
    });
  }, [
    matrixWidth,
    matrixHeight,
    brightness,
    orientation,
    writeWithResponse,
    autoRestore,
    autoReconnect,
    syncClockOnConnect,
    glassTierPref,
    text,
    textColor,
    lastDeviceName,
    lastDeviceId,
    clockStyle,
    showDate,
    format24,
    scoreP1,
    scoreP2,
    rhythmStyle,
    rhythmLevels,
    activeCanvasDataUrl,
    lastSnapshot,
    savedScenes,
    savedDrawings,
  ]);

  // Resize drawing buffer when matrix dimensions change
  const resizeMatrix = useCallback((nextW: number, nextH: number) => {
    setMatrixWidth(nextW);
    setMatrixHeight(nextH);
    setLastUploadedGif(null);
    setUndoStack([]);
    setRedoStack([]);
    setImageRgba((prev) => {
      if (prev.length === nextW * nextH * 4) return prev;
      return stampSpriteToRgba(STARTER_SPRITES[0], nextW, nextH);
    });
    setImageVersion((v) => v + 1);
    if (
      (nextW !== 32 || nextH !== 32) &&
      (textAnimation === TextAnimation.SCROLL_UP || textAnimation === TextAnimation.SCROLL_DOWN)
    ) {
      setTextAnimation(TextAnimation.SCROLL_LEFT);
    }
  }, [textAnimation]);

  const execute = useCallback(
    async (plan: SendPlan, options?: { silent?: boolean; onOkMessage?: string }) => {
      const session = sessionRef.current;
      if (!session) return false;
      if (!options?.silent) setBusy(true);
      try {
        const { result, log } = await session.sendPlan(plan);
        setLogs((prev) => [log, ...prev].slice(0, 40));
        if (!result.success) {
          showNotice(result.error ?? 'Failed to send command.', 'err');
          return false;
        }
        if (!options?.silent) {
          const prefix = connected ? 'Sent to board' : 'Previewed';
          showNotice(options?.onOkMessage ?? `${prefix}: ${plan.summary ?? plan.id}`, connected ? 'ok' : 'info');
        }
        return true;
      } finally {
        if (!options?.silent) setBusy(false);
      }
    },
    [connected, showNotice]
  );

  // Sync preview mode naturally when switching main tabs
  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    if (tab === 'text') setPreviewMode('text');
    else if (tab === 'draw') setPreviewMode('image');
    else if (tab === 'clock') setPreviewMode('clock');
    else if (tab === 'modes') setPreviewMode('rhythm');
  };

  // Save latest board state snapshot for automatic restore after unplug/reconnect
  const recordSnapshot = useCallback(
    (content?: BoardContentState, overrides?: Partial<BoardSnapshot>): BoardSnapshot => {
      const next: BoardSnapshot = {
        version: 1,
        updatedAt: Date.now(),
        powerOn: overrides?.powerOn ?? powerOnRef.current,
        brightness: overrides?.brightness ?? brightnessRef.current,
        orientation: overrides?.orientation ?? orientationRef.current,
        funMode: overrides?.funMode ?? funModeRef.current,
        matrixWidth: overrides?.matrixWidth ?? matrixWidthRef.current,
        matrixHeight: overrides?.matrixHeight ?? matrixHeightRef.current,
        content: content ?? lastSnapshotRef.current?.content ?? { kind: 'none' },
      };
      lastSnapshotRef.current = next;
      setLastSnapshot(next);
      return next;
    },
    []
  );

  // Decode a PNG data URL into RGBA bytes matched to target dimensions
  const decodeDataUrlToRgba = useCallback(async (dataUrl: string, w: number, h: number) => {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not decode saved image.'));
      img.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0, w, h);
    return new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
  }, []);

  // Build and replay full board state (power, orientation, brightness, clock sync, active content, fun mode)
  const restoreBoardSnapshot = useCallback(
    async (
      snapshot: BoardSnapshot,
      options?: { syncClock?: boolean; syncUi?: boolean; silent?: boolean }
    ): Promise<boolean> => {
      const session = sessionRef.current;
      if (!session) return false;
      setRestoring(true);
      try {
        if (options?.syncUi) {
          setPowerOn(snapshot.powerOn);
          setBrightness(snapshot.brightness);
          setOrientation(snapshot.orientation);
          setFunMode(snapshot.funMode);
          if (
            snapshot.matrixWidth !== matrixWidthRef.current ||
            snapshot.matrixHeight !== matrixHeightRef.current
          ) {
            setMatrixWidth(snapshot.matrixWidth);
            setMatrixHeight(snapshot.matrixHeight);
          }
          const c = snapshot.content;
          if (c.kind === 'text') {
            setText(c.text);
            setTextColor(c.color);
            setTextBgColor(c.bgColor);
            setTextAnimation(c.animation);
            setTextSpeed(c.speed);
            setRainbowMode(c.rainbowMode);
            setTextSaveSlot(c.saveSlot);
            setPreviewMode('text');
          } else if (c.kind === 'image') {
            try {
              const rgba = await decodeDataUrlToRgba(c.dataUrl, snapshot.matrixWidth, snapshot.matrixHeight);
              imageRgbaRef.current = rgba;
              setImageRgba(rgba);
              setLastUploadedGif(null);
              setImageVersion((v) => v + 1);
            } catch {
              // Ignore decode error and still send hardware state
            }
            setImageSaveSlot(c.saveSlot);
            setPreviewMode('image');
          } else if (c.kind === 'gif') {
            try {
              setLastUploadedGif(base64ToBytes(c.base64));
            } catch {
              // Ignore GIF decode error
            }
            setImageSaveSlot(c.saveSlot);
            setPreviewMode('image');
          } else if (c.kind === 'clock') {
            setClockStyle(c.style);
            setShowDate(c.showDate);
            setFormat24(c.format24);
            setPreviewMode('clock');
          } else if (c.kind === 'scoreboard') {
            setScoreP1(c.scoreP1);
            setScoreP2(c.scoreP2);
            setPreviewMode('scoreboard');
          } else if (c.kind === 'rhythm') {
            setRhythmStyle(c.style);
            setRhythmLevels(c.levels);
            setPreviewMode('rhythm');
          } else if (c.kind === 'rhythm2') {
            setPreviewMode('rhythm');
          } else if (c.kind === 'slot') {
            setSlotInput(c.slot);
          }
        }

        const { before, after } = buildBaseHardwareRestorePlans(
          snapshot,
          options?.syncClock ?? syncClockRef.current
        );

        let contentPlan: SendPlan | null = null;
        const c = snapshot.content;
        if (c.kind === 'text') {
          contentPlan = buildTextSendPlan({
            text: c.text,
            color: c.color,
            bgColor: c.bgColor,
            animation: c.animation,
            speed: c.speed,
            rainbowMode: c.rainbowMode,
            saveSlot: c.saveSlot,
            deviceWidth: snapshot.matrixWidth,
            deviceHeight: snapshot.matrixHeight,
          });
        } else if (c.kind === 'image') {
          const resp = await fetch(c.dataUrl);
          const pngBytes = new Uint8Array(await resp.arrayBuffer());
          contentPlan = buildImageSendPlan(pngBytes, false, c.saveSlot);
        } else if (c.kind === 'gif') {
          const gifBytes = base64ToBytes(c.base64);
          contentPlan = buildImageSendPlan(gifBytes, true, c.saveSlot);
        } else if (c.kind === 'clock') {
          contentPlan = setClockModePlan({
            style: c.style,
            showDate: c.showDate,
            format24: c.format24,
          });
        } else if (c.kind === 'scoreboard') {
          contentPlan = setScoresPlan(c.scoreP1, c.scoreP2);
        } else if (c.kind === 'rhythm') {
          contentPlan = setRhythmModePlan(c.style, c.levels);
        } else if (c.kind === 'rhythm2') {
          contentPlan = setRhythmMode2Plan(c.style, c.speed);
        } else if (c.kind === 'slot') {
          contentPlan = showSlotPlan(c.slot);
        }

        const plans = [...before, ...(contentPlan ? [contentPlan] : []), ...after];
        for (const plan of plans) {
          const { result, log } = await session.sendPlan(plan);
          setLogs((prev) => [log, ...prev].slice(0, 40));
          if (!result.success) {
            if (!options?.silent) {
              showNotice(result.error ?? `Restore stopped at ${plan.id}.`, 'err');
            }
            return false;
          }
        }
        lastSnapshotRef.current = { ...snapshot, updatedAt: Date.now() };
        setLastSnapshot(lastSnapshotRef.current);
        if (!options?.silent) {
          showNotice(
            session.getState().connected ? 'Board state restored.' : 'Scene applied to preview.',
            session.getState().connected ? 'ok' : 'info'
          );
        }
        return true;
      } catch (err) {
        if (!options?.silent) {
          showNotice(err instanceof Error ? err.message : 'Failed to restore board state.', 'err');
        }
        return false;
      } finally {
        setRestoring(false);
      }
    },
    [decodeDataUrlToRgba, showNotice]
  );
  restoreBoardSnapshotRef.current = restoreBoardSnapshot;

  // Exponential-backoff auto-reconnect loop after unexpected unplug/disconnect
  const startAutoReconnect = useCallback(() => {
    if (reconnectRunningRef.current) return;
    const savedId = lastDeviceIdRef.current;
    const savedName = lastDeviceNameRef.current;
    if (!savedId && !savedName) return;

    const delays = [2000, 4000, 6000, 10000, 15000];
    reconnectCancelRef.current = false;
    reconnectRunningRef.current = true;
    setReconnecting(true);
    setReconnectAttempt(0);

    (async () => {
      for (let i = 0; i < delays.length; i++) {
        if (reconnectCancelRef.current) break;
        setReconnectAttempt(i + 1);
        await new Promise((r) => setTimeout(r, delays[i]));
        if (reconnectCancelRef.current) break;

        try {
          const session = sessionRef.current!;
          if (transportCaps.nativeAvailable && savedId) {
            const info = await session.reconnectNativeById(savedId, savedName || 'iPixel Board');
            if (reconnectCancelRef.current) return;
            setConnected(true);
            setDeviceName(savedName || 'iPixel Board');
            setDeviceInfo(info);
            resizeMatrix(info.width, info.height);
            reconnectRunningRef.current = false;
            setReconnecting(false);
            setReconnectAttempt(0);
            if (autoRestoreRef.current && lastSnapshotRef.current) {
              showNotice('Reconnected — restoring your board state…', 'info');
              await restoreBoardSnapshotRef.current(lastSnapshotRef.current);
            } else {
              showNotice(`Reconnected to ${savedName || 'board'}`, 'ok');
            }
            return;
          }
          if (transportCaps.webBluetoothAvailable) {
            const res = await session.tryReconnectWebBluetooth(savedId, savedName);
            if (res) {
              if (reconnectCancelRef.current) return;
              setConnected(true);
              setDeviceName(res.deviceName);
              setDeviceInfo(res.deviceInfo);
              setLastDeviceId(res.deviceId);
              setLastDeviceName(res.deviceName);
              resizeMatrix(res.deviceInfo.width, res.deviceInfo.height);
              reconnectRunningRef.current = false;
              setReconnecting(false);
              setReconnectAttempt(0);
              if (autoRestoreRef.current && lastSnapshotRef.current) {
                showNotice('Reconnected — restoring your board state…', 'info');
                await restoreBoardSnapshotRef.current(lastSnapshotRef.current);
              } else {
                showNotice(`Reconnected to ${res.deviceName}`, 'ok');
              }
              return;
            }
          }
        } catch {
          // Board still booting or out of range; keep retrying
        }
      }
      reconnectRunningRef.current = false;
      setReconnecting(false);
      setReconnectAttempt(0);
      if (!reconnectCancelRef.current) {
        showNotice('Could not reconnect automatically. Tap Connect when the board is powered on.', 'info');
      }
    })();
  }, [resizeMatrix, showNotice, transportCaps.nativeAvailable, transportCaps.webBluetoothAvailable]);
  startAutoReconnectRef.current = startAutoReconnect;

  // Connect handlers
  const handleConnectedNative = async (device: DiscoveredDevice) => {
    stopAutoReconnect();
    const info = await sessionRef.current!.connectNative(device);
    setConnected(true);
    setDeviceName(device.name);
    setDeviceInfo(info);
    setLastDeviceId(device.id);
    setLastDeviceName(device.name);
    resizeMatrix(info.width, info.height);
    if (autoRestoreRef.current && lastSnapshotRef.current) {
      showNotice(`Connected to ${device.name} — restoring state…`, 'info');
      await restoreBoardSnapshot(lastSnapshotRef.current);
    } else {
      showNotice(`Connected to ${device.name} (${info.width}×${info.height})`, 'ok');
    }
  };

  const handleConnectWebBluetooth = async (acceptAll: boolean) => {
    stopAutoReconnect();
    const { deviceId: id, deviceName: name, deviceInfo: info } =
      await sessionRef.current!.connectWebBluetooth(acceptAll);
    setConnected(true);
    setDeviceName(name);
    setDeviceInfo(info);
    setLastDeviceId(id);
    setLastDeviceName(name);
    resizeMatrix(info.width, info.height);
    if (autoRestoreRef.current && lastSnapshotRef.current) {
      showNotice(`Connected to ${name} — restoring state…`, 'info');
      await restoreBoardSnapshot(lastSnapshotRef.current);
    } else {
      showNotice(`Connected to ${name} (${info.width}×${info.height})`, 'ok');
    }
  };

  const handleDisconnect = async () => {
    stopAutoReconnect();
    await sessionRef.current?.disconnect();
    setConnected(false);
    setDeviceName(null);
    setDeviceInfo(null);
    showNotice('Disconnected from board.', 'info');
  };

  // Hardware quick controls
  const brightnessTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleBrightnessChange = (val: number) => {
    setBrightness(val);
    if (brightnessTimerRef.current) clearTimeout(brightnessTimerRef.current);
    brightnessTimerRef.current = setTimeout(() => {
      recordSnapshot(undefined, { brightness: val });
      execute(setBrightnessPlan(val), { silent: !connected });
    }, 140);
  };

  const handleOrientationChange = (val: number) => {
    setOrientation(val);
    recordSnapshot(undefined, { orientation: val });
    execute(setOrientationPlan(val));
  };

  // Text send
  const handleSendText = async () => {
    try {
      setPreviewMode('text');
      const plan = buildTextSendPlan({
        text,
        color: textColor,
        bgColor: textBgColor,
        animation: textAnimation,
        speed: textSpeed,
        rainbowMode,
        saveSlot: textSaveSlot,
        deviceWidth: matrixWidth,
        deviceHeight: matrixHeight,
      });
      const ok = await execute(plan, {
        onOkMessage:
          textSaveSlot > 0
            ? connected
              ? `Saved text to board ROM slot #${textSaveSlot}`
              : `Previewed text save → ROM slot #${textSaveSlot}`
            : undefined,
      });
      if (ok) {
        recordSnapshot({
          kind: 'text',
          text,
          color: textColor,
          bgColor: textBgColor,
          animation: textAnimation,
          speed: textSpeed,
          rainbowMode,
          saveSlot: textSaveSlot,
        });
      }
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err), 'err');
    }
  };

  const pushUndoSnapshot = useCallback((snapshot: Uint8ClampedArray) => {
    setUndoStack((prev) => [...prev.slice(-29), new Uint8ClampedArray(snapshot)]);
    setRedoStack([]);
  }, []);

  const commitCanvasChange = useCallback(
    (nextRgba: Uint8ClampedArray, clearUpload = false) => {
      pushUndoSnapshot(imageRgbaRef.current);
      if (clearUpload) {
        setLastUploadedFile(null);
        setLastCropParams(null);
        setImageReport(null);
      }
      setLastUploadedGif(null);
      setImageRgba(nextRgba);
      setImageVersion((v) => v + 1);
      setPreviewMode('image');
    },
    [pushUndoSnapshot]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setRedoStack((r) => [...r.slice(-29), new Uint8ClampedArray(imageRgbaRef.current)]);
      setLastUploadedGif(null);
      setImageRgba(previous);
      setImageVersion((v) => v + 1);
      setPreviewMode('image');
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [...u.slice(-29), new Uint8ClampedArray(imageRgbaRef.current)]);
      setLastUploadedGif(null);
      setImageRgba(next);
      setImageVersion((v) => v + 1);
      setPreviewMode('image');
      return prev.slice(0, -1);
    });
  }, []);

  // Keyboard shortcuts for Undo / Redo (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Interactive pixel draw (supports drag-to-paint with ONE batched Undo snapshot per stroke)
  const handlePixelPointer = (x: number, y: number, isStart = true) => {
    setPreviewMode('image');
    setLastUploadedGif(null);

    if (drawTool === 'eyedropper') {
      if (!isStart) return;
      const idx = (y * matrixWidth + x) * 4;
      const r = imageRgbaRef.current[idx] ?? 0;
      const g = imageRgbaRef.current[idx + 1] ?? 0;
      const b = imageRgbaRef.current[idx + 2] ?? 0;
      const hex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
      setBrushColor(hex);
      setDrawTool('brush');
      showNotice(`Picked color ${hex.toUpperCase()}`, 'info');
      return;
    }

    if (drawTool === 'bucket') {
      if (!isStart) return;
      const [r, g, b] = parseHexColor(brushColor);
      const filled = floodFillRgba(imageRgbaRef.current, matrixWidth, matrixHeight, x, y, [r, g, b], 255);
      commitCanvasChange(filled);
      return;
    }

    const [r, g, b] = drawTool === 'eraser' ? [0, 0, 0] : parseHexColor(brushColor);
    const nextHex =
      drawTool === 'eraser'
        ? '000000'
        : [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');

    const idx = (y * matrixWidth + x) * 4;
    const prevR = imageRgbaRef.current[idx] ?? 0;
    const prevG = imageRgbaRef.current[idx + 1] ?? 0;
    const prevB = imageRgbaRef.current[idx + 2] ?? 0;
    const prevA = imageRgbaRef.current[idx + 3] ?? 255;
    const targetA = drawTool === 'eraser' ? 0 : 255;
    if (prevR === r && prevG === g && prevB === b && prevA === targetA) {
      return;
    }

    if (isStart) {
      pushUndoSnapshot(imageRgbaRef.current);
    }
    const copy = new Uint8ClampedArray(imageRgbaRef.current);
    copy[idx] = r;
    copy[idx + 1] = g;
    copy[idx + 2] = b;
    copy[idx + 3] = targetA;
    imageRgbaRef.current = copy;
    setImageRgba(copy);
    setImageVersion((v) => v + 1);

    if (liveSync && connected) {
      execute(setPixelPlan(x, y, nextHex, { width: matrixWidth, height: matrixHeight }), {
        silent: true,
      });
    }
  };

  const handleToggleLiveSync = async (enabled: boolean) => {
    setLiveSync(enabled);
    setFunMode(enabled);
    if (connected) {
      await execute(setFunModePlan(enabled), {
        onOkMessage: enabled ? 'Live pixel mode ON' : 'Live pixel mode OFF',
      });
    }
  };

  const handleClearCanvas = () => {
    commitCanvasChange(createEmptyRgba(matrixWidth, matrixHeight), true);
  };

  const handleFlipX = () => {
    commitCanvasChange(flipRgbaHorizontal(imageRgbaRef.current, matrixWidth, matrixHeight));
  };

  const handleFlipY = () => {
    commitCanvasChange(flipRgbaVertical(imageRgbaRef.current, matrixWidth, matrixHeight));
  };

  const handleShift = (dx: number, dy: number) => {
    commitCanvasChange(shiftRgba(imageRgbaRef.current, matrixWidth, matrixHeight, dx, dy));
  };

  const handleInvert = () => {
    commitCanvasChange(invertRgba(imageRgbaRef.current));
  };

  const handleExportPng = async () => {
    try {
      const pngBytes = await renderRgbaToPngBytes(matrixWidth, matrixHeight, imageRgbaRef.current);
      const blob = new Blob([pngBytes.buffer as ArrayBuffer], { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ipixel-${matrixWidth}x${matrixHeight}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showNotice(`Exported ${matrixWidth}×${matrixHeight} 24-bit RGB PNG`, 'ok');
    } catch {
      showNotice('Could not export PNG.', 'err');
    }
  };

  const handleStampSprite = (sprite: PixelSprite) => {
    commitCanvasChange(stampSpriteToRgba(sprite, matrixWidth, matrixHeight), true);
  };

  const handleGenerateRandom = () => {
    const { rgba, hashLabel } = generateRandhashRgba(matrixWidth, matrixHeight);
    commitCanvasChange(rgba, true);
    setImageReport(`Generated blur art (${hashLabel}) → ${matrixWidth}×${matrixHeight} 24-bit RGB PNG`);
  };

  const applyUploadedFile = useCallback(
    async (
      file: File,
      nextFit: FitMode,
      nextQuality: ScaleQuality,
      nextBright: number,
      nextContrast: number,
      resetAdjust = false,
      cropOverride?: CropParams | null
    ) => {
      const seq = ++reprocessSeqRef.current;
      try {
        const b = resetAdjust ? 0 : nextBright;
        const c = resetAdjust ? 0 : nextContrast;
        if (resetAdjust) {
          setImgBrightness(0);
          setImgContrast(0);
        }
        const res = cropOverride
          ? await processImageFileWithCrop(file, matrixWidth, matrixHeight, cropOverride, nextQuality, b, c)
          : await processImageFileToMatrix(file, matrixWidth, matrixHeight, nextFit, nextQuality, b, c);
        if (seq !== reprocessSeqRef.current) return;
        pushUndoSnapshot(imageRgbaRef.current);
        setLastUploadedFile(file);
        setLastCropParams(cropOverride ?? null);
        setImageRgba(res.rgba);
        setImageVersion((v) => v + 1);
        setLastUploadedGif(res.isGif ? res.bytes : null);
        setImageReport(res.report);
        setPreviewMode('image');
        showNotice(`Ready: ${res.isGif ? `${res.frameCount}-frame GIF89a` : '24-bit RGB PNG'}`, 'ok');
      } catch (err) {
        if (seq !== reprocessSeqRef.current) return;
        showNotice(err instanceof Error ? err.message : 'Failed to decode image.', 'err');
      }
    },
    [matrixWidth, matrixHeight, showNotice, pushUndoSnapshot]
  );

  // Route static uploads through the interactive cropper; keep animated GIFs multi-frame
  const handleUploadFile = useCallback(
    async (file: File) => {
      const animated = await isAnimatedGifFile(file);
      if (animated) {
        await applyUploadedFile(file, fitMode, scaleQuality, 0, 0, true, null);
        return;
      }
      setPendingCropFile(file);
      setCropModalOpen(true);
    },
    [applyUploadedFile, fitMode, scaleQuality]
  );

  const handleRecrop = () => {
    if (!lastUploadedFile || lastUploadedGif) return;
    setPendingCropFile(lastUploadedFile);
    setCropModalOpen(true);
  };

  const handleApplyCrop = async (crop: CropParams) => {
    const file = pendingCropFile;
    setCropModalOpen(false);
    setPendingCropFile(null);
    if (!file) return;
    await applyUploadedFile(file, fitMode, scaleQuality, 0, 0, true, crop);
  };

  const handleSkipCropFit = async () => {
    const file = pendingCropFile;
    setCropModalOpen(false);
    setPendingCropFile(null);
    if (!file) return;
    setFitMode('fit');
    await applyUploadedFile(file, 'fit', scaleQuality, 0, 0, true, null);
  };

  // Re-process currently loaded image when Fit / Scale / Exposure / Contrast changes (guarded against stale async)
  useEffect(() => {
    if (!lastUploadedFile) return;
    const seq = ++reprocessSeqRef.current;
    const t = setTimeout(() => {
      const job = lastCropParams
        ? processImageFileWithCrop(
            lastUploadedFile,
            matrixWidth,
            matrixHeight,
            lastCropParams,
            scaleQuality,
            imgBrightness,
            imgContrast
          )
        : processImageFileToMatrix(
            lastUploadedFile,
            matrixWidth,
            matrixHeight,
            fitMode,
            scaleQuality,
            imgBrightness,
            imgContrast
          );
      job
        .then((res) => {
          if (seq !== reprocessSeqRef.current) return;
          setImageRgba(res.rgba);
          setImageVersion((v) => v + 1);
          setLastUploadedGif(res.isGif ? res.bytes : null);
          setImageReport(res.report);
        })
        .catch(() => {});
    }, 80);
    return () => clearTimeout(t);
  }, [lastUploadedFile, lastCropParams, matrixWidth, matrixHeight, fitMode, scaleQuality, imgBrightness, imgContrast]);

  // Allow pasting any image directly from clipboard (Ctrl+V / Cmd+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            setActiveTab('draw');
            handleUploadFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleUploadFile]);

  const handleSendDrawing = async () => {
    try {
      setPreviewMode('image');
      if (sendMethod === 'pixels') {
        const plans = buildDirectPixelPaintPlans(matrixWidth, matrixHeight, imageRgba);
        setBusy(true);
        setFunMode(true);
        try {
          for (let i = 0; i < plans.length; i++) {
            setSendProgress(`Painting ${i}/${plans.length - 1}…`);
            const res = await sessionRef.current!.sendPlan(plans[i]);
            if (i === 0 || i === plans.length - 1) {
              setLogs((prev) => [res.log, ...prev].slice(0, 40));
            }
            if (!res.result.success) {
              showNotice(res.result.error ?? 'Failed during direct paint.', 'err');
              return;
            }
          }
          const pngBytes = await renderRgbaToPngBytes(matrixWidth, matrixHeight, imageRgba);
          recordSnapshot(
            {
              kind: 'image',
              dataUrl: `data:image/png;base64,${bytesToBase64(pngBytes)}`,
              width: matrixWidth,
              height: matrixHeight,
              saveSlot: imageSaveSlot,
            },
            { funMode: true }
          );
          showNotice(
            connected
              ? `Painted ${plans.length - 1} pixels directly on board`
              : `Simulated ${plans.length - 1} direct pixel writes`,
            connected ? 'ok' : 'info'
          );
        } finally {
          setSendProgress(null);
          setBusy(false);
        }
        return;
      }

      if (lastUploadedGif) {
        const plan = buildImageSendPlan(lastUploadedGif, true, imageSaveSlot);
        const ok = await execute(plan, {
          onOkMessage:
            imageSaveSlot > 0
              ? connected
                ? `Saved GIF to board ROM slot #${imageSaveSlot}`
                : `Previewed GIF save → ROM slot #${imageSaveSlot}`
              : undefined,
        });
        if (ok) {
          if (lastUploadedGif.length <= MAX_PERSISTED_GIF_BYTES) {
            recordSnapshot({
              kind: 'gif',
              base64: bytesToBase64(lastUploadedGif),
              width: matrixWidth,
              height: matrixHeight,
              saveSlot: imageSaveSlot,
            });
          } else {
            const fallbackPng = await renderRgbaToPngBytes(matrixWidth, matrixHeight, imageRgba);
            recordSnapshot({
              kind: 'image',
              dataUrl: `data:image/png;base64,${bytesToBase64(fallbackPng)}`,
              width: matrixWidth,
              height: matrixHeight,
              saveSlot: imageSaveSlot,
            });
          }
        }
        return;
      }

      const pngBytes = await renderRgbaToPngBytes(matrixWidth, matrixHeight, imageRgba);
      const plan = buildImageSendPlan(pngBytes, false, imageSaveSlot);
      const ok = await execute(plan, {
        onOkMessage:
          imageSaveSlot > 0
            ? connected
              ? `Saved image to board ROM slot #${imageSaveSlot}`
              : `Previewed image save → ROM slot #${imageSaveSlot}`
            : undefined,
      });
      if (ok) {
        recordSnapshot({
          kind: 'image',
          dataUrl: `data:image/png;base64,${bytesToBase64(pngBytes)}`,
          width: matrixWidth,
          height: matrixHeight,
          saveSlot: imageSaveSlot,
        });
      }
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err), 'err');
    }
  };

  const handleSaveDrawing = async () => {
    try {
      const pngBytes = await renderRgbaToPngBytes(matrixWidth, matrixHeight, imageRgba);
      const bin = Array.from(pngBytes, (b) => String.fromCharCode(b)).join('');
      const dataUrl = `data:image/png;base64,${btoa(bin)}`;
      const name = `Art ${savedDrawings.length + 1}`;
      const next: SavedDrawing = {
        id: `${Date.now()}`,
        name,
        width: matrixWidth,
        height: matrixHeight,
        dataUrl,
        createdAt: Date.now(),
      };
      setSavedDrawings((prev) => [next, ...prev].slice(0, 12));
      showNotice(`Saved "${name}" locally`, 'ok');
    } catch {
      showNotice('Could not save drawing.', 'err');
    }
  };

  const handleLoadDrawing = async (drawing: SavedDrawing) => {
    try {
      const res = await fetch(drawing.dataUrl);
      const blob = await res.blob();
      const file = new File([blob], `${drawing.name}.png`, { type: 'image/png' });
      await applyUploadedFile(file, 'fit', 'crisp', 0, 0, true, null);
    } catch {
      showNotice('Could not load saved drawing.', 'err');
    }
  };

  const handleDeleteDrawing = (id: string) => {
    setSavedDrawings((prev) => prev.filter((d) => d.id !== id));
  };

  // Clock / Score / Timer handlers
  const handleApplyClock = async () => {
    setPreviewMode('clock');
    // Always sync phone time first so 1 tap guarantees accurate board time + style
    await execute(setTimePlan(), { silent: true });
    const ok = await execute(setClockModePlan({ style: clockStyle, showDate, format24 }), {
      onOkMessage: connected
        ? `Synced time & activated Clock Face #${clockStyle + 1}`
        : `Previewed sync & Clock Face #${clockStyle + 1}`,
    });
    if (ok) {
      recordSnapshot({ kind: 'clock', style: clockStyle, showDate, format24 });
    }
  };

  const handleSyncTime = () => {
    execute(setTimePlan());
  };

  const handleScoreChange = (p1: number, p2: number) => {
    setScoreP1(p1);
    setScoreP2(p2);
    setPreviewMode('scoreboard');
  };

  const handleApplyScores = async () => {
    setPreviewMode('scoreboard');
    const ok = await execute(setScoresPlan(scoreP1, scoreP2));
    if (ok) {
      recordSnapshot({ kind: 'scoreboard', scoreP1, scoreP2 });
    }
  };

  const handleTimerAction = (action: TimerAction) => {
    execute(setTimerPlan(action));
  };

  // Rhythm & slot handlers
  const handleSendRhythm = async () => {
    setPreviewMode('rhythm');
    const ok = await execute(setRhythmModePlan(rhythmStyle, rhythmLevels));
    if (ok) {
      recordSnapshot({ kind: 'rhythm', style: rhythmStyle, levels: [...rhythmLevels] });
    }
  };

  const handleSendRhythm2 = async (style: number, speed: number) => {
    setPreviewMode('rhythm');
    const ok = await execute(setRhythmMode2Plan(style, speed));
    if (ok) {
      recordSnapshot({ kind: 'rhythm2', style, speed });
    }
  };

  const handleFunModeToggle = (enable: boolean) => {
    setFunMode(enable);
    if (!enable) setLiveSync(false);
    recordSnapshot(undefined, { funMode: enable });
    execute(setFunModePlan(enable));
  };

  // Saved Scenes (1-tap recall of full board state)
  const buildSnapshotFromCurrentUi = useCallback(async (): Promise<BoardSnapshot> => {
    let content: BoardContentState;
    if (previewMode === 'text') {
      content = {
        kind: 'text',
        text,
        color: textColor,
        bgColor: textBgColor,
        animation: textAnimation,
        speed: textSpeed,
        rainbowMode,
        saveSlot: textSaveSlot,
      };
    } else if (previewMode === 'image') {
      if (lastUploadedGif && lastUploadedGif.length <= MAX_PERSISTED_GIF_BYTES) {
        content = {
          kind: 'gif',
          base64: bytesToBase64(lastUploadedGif),
          width: matrixWidth,
          height: matrixHeight,
          saveSlot: imageSaveSlot,
        };
      } else {
        const pngBytes = await renderRgbaToPngBytes(matrixWidth, matrixHeight, imageRgbaRef.current);
        content = {
          kind: 'image',
          dataUrl: `data:image/png;base64,${bytesToBase64(pngBytes)}`,
          width: matrixWidth,
          height: matrixHeight,
          saveSlot: imageSaveSlot,
        };
      }
    } else if (previewMode === 'clock') {
      content = { kind: 'clock', style: clockStyle, showDate, format24 };
    } else if (previewMode === 'scoreboard') {
      content = { kind: 'scoreboard', scoreP1, scoreP2 };
    } else if (previewMode === 'rhythm') {
      content = { kind: 'rhythm', style: rhythmStyle, levels: [...rhythmLevels] };
    } else {
      content = lastSnapshotRef.current?.content ?? { kind: 'none' };
    }
    return {
      version: 1,
      updatedAt: Date.now(),
      powerOn,
      brightness,
      orientation,
      funMode,
      matrixWidth,
      matrixHeight,
      content,
    };
  }, [
    brightness,
    clockStyle,
    format24,
    funMode,
    imageSaveSlot,
    lastUploadedGif,
    matrixHeight,
    matrixWidth,
    orientation,
    powerOn,
    previewMode,
    rainbowMode,
    rhythmLevels,
    rhythmStyle,
    scoreP1,
    scoreP2,
    showDate,
    text,
    textAnimation,
    textBgColor,
    textColor,
    textSaveSlot,
    textSpeed,
  ]);

  const handleSaveScene = async (name: string) => {
    try {
      const snap = await buildSnapshotFromCurrentUi();
      const scene: SavedScene = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        createdAt: Date.now(),
        snapshot: snap,
      };
      setSavedScenes((prev) => [scene, ...prev].slice(0, 20));
      lastSnapshotRef.current = snap;
      setLastSnapshot(snap);
      showNotice(`Saved scene "${name}"`, 'ok');
    } catch {
      showNotice('Could not save scene.', 'err');
    }
  };

  const handleApplyScene = async (scene: SavedScene) => {
    await restoreBoardSnapshot(scene.snapshot, { syncUi: true, syncClock: syncClockOnConnect });
  };

  const handleDeleteScene = (id: string) => {
    setSavedScenes((prev) => prev.filter((s) => s.id !== id));
  };

  // JSON Workspace Backup Export / Import
  const handleExportBackup = () => {
    try {
      const json = buildWorkspaceBackup({
        lastSnapshot,
        savedScenes,
        savedDrawings,
        settings: {
          matrixWidth,
          matrixHeight,
          brightness,
          orientation,
          writeWithResponse,
          autoRestore,
          autoReconnect,
          syncClockOnConnect,
        },
      });
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ipixel-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showNotice('Exported scenes, art & settings backup.', 'ok');
    } catch {
      showNotice('Could not export backup.', 'err');
    }
  };

  const handleImportBackup = async (file: File) => {
    try {
      const raw = await file.text();
      const backup = parseWorkspaceBackup(raw);
      if (backup.savedScenes.length > 0) setSavedScenes(backup.savedScenes.slice(0, 20));
      if (backup.savedDrawings.length > 0) setSavedDrawings(backup.savedDrawings.slice(0, 12));
      if (backup.lastSnapshot) {
        lastSnapshotRef.current = backup.lastSnapshot;
        setLastSnapshot(backup.lastSnapshot);
      }
      if (backup.settings) {
        setMatrixWidth(backup.settings.matrixWidth);
        setMatrixHeight(backup.settings.matrixHeight);
        setBrightness(backup.settings.brightness);
        setOrientation(backup.settings.orientation);
        setWriteWithResponse(backup.settings.writeWithResponse);
        setAutoRestore(backup.settings.autoRestore);
        setAutoReconnect(backup.settings.autoReconnect);
        setSyncClockOnConnect(backup.settings.syncClockOnConnect);
      }
      showNotice(
        `Imported ${backup.savedScenes.length} scene${backup.savedScenes.length === 1 ? '' : 's'} & ${backup.savedDrawings.length} drawing${backup.savedDrawings.length === 1 ? '' : 's'}.`,
        'ok'
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Invalid backup file.', 'err');
    }
  };

  const statusLabel = connected
    ? deviceName ?? 'Connected'
    : 'Simulator';

  const activeTabIndex = Math.max(0, NAV_TABS.findIndex((t) => t.id === activeTab));
  const orientationIndex = Math.max(0, ORIENTATION_OPTIONS.findIndex((o) => o.id === orientation));

  const navItems = useMemo(
    () =>
      NAV_TABS.map((tab) => {
        const Icon = tab.icon;
        return {
          label: tab.label,
          icon: <Icon className="h-[19px] w-[19px]" strokeWidth={1.8} />,
          activeIcon: <Icon className="h-[19px] w-[19px]" strokeWidth={2.35} />,
        };
      }),
    []
  );

  const desktopSegOptions = useMemo(
    () =>
      NAV_TABS.map((tab) => {
        const Icon = tab.icon;
        return {
          label: tab.label,
          icon: <Icon className="h-3.5 w-3.5" strokeWidth={2} />,
        };
      }),
    []
  );

  return (
    <div className="relative min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      {/* Pure neutral dark studio backdrop with subtle monochrome grid so clear glass refracts depth */}
      <div className="ambient-studio" aria-hidden="true">
        <div className="ambient-grid" />
        <div className="ambient-orb ambient-orb-1" />
        <div className="ambient-orb ambient-orb-2" />
      </div>

      {/* 3-Zone Top Bar Contract */}
      <header className="ipx-topbar sticky top-0 z-30 border-b border-white/10 pt-safe">
        <div className="mx-auto flex h-[52px] md:h-[60px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleSelectTab('text');
            }}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 transition-opacity hover:opacity-85"
          >
            iPixel
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center justify-center shrink-0"
          >
            <GlassSegmented
              aria-label="Workspace sections"
              options={desktopSegOptions}
              value={activeTabIndex}
              onChange={(idx) => handleSelectTab(NAV_TABS[idx].id)}
              size="md"
              intensity={6}
            />
          </nav>

          <div className="shrink-0">
            <GlassButton
              type="button"
              size="sm"
              variant={connected ? 'clear' : 'filled'}
              tint="#f4f4f5"
              icon={connected ? <Unplug className="h-3.5 w-3.5" /> : <Bluetooth className="h-3.5 w-3.5" />}
              onClick={() => (connected ? handleDisconnect() : setConnectOpen(true))}
            >
              {connected ? 'Disconnect' : 'Connect'}
            </GlassButton>
          </div>
        </div>
      </header>

      {/* Main studio canvas */}
      <main
        id="top"
        className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 sm:px-6 md:pt-7 md:pb-14"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8 items-start">
          {/* Left column: Sticky Live LED Matrix Preview + clear Liquid Glass hardware dock */}
          <section className="space-y-4 lg:col-span-6 lg:sticky lg:top-[84px]">
            <div className="flex items-center justify-between gap-4 px-1">
              <div className="flex items-center gap-2 text-xs text-zinc-300">
                <span
                  aria-hidden="true"
                  className={`inline-block h-2 w-2 rounded-full transition-colors ${
                    connected
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                      : 'bg-white/70'
                  }`}
                />
                <span className={connected ? 'text-emerald-300 font-medium' : 'text-zinc-200 font-medium'}>
                  {statusLabel}
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="font-mono tabular-nums text-zinc-300">
                  {matrixWidth}×{matrixHeight}
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="capitalize text-zinc-400">{previewMode}</span>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-zinc-200">
                <span className="select-none">{powerOn ? 'On' : 'Off'}</span>
                <GlassSwitch
                  checked={powerOn}
                  onChange={(next) => {
                    setPowerOn(next);
                    recordSnapshot(undefined, { powerOn: next });
                    execute(setPowerPlan(next));
                  }}
                  tint="#30d158"
                  aria-label={powerOn ? 'Turn board off' : 'Turn board on'}
                />
              </label>
            </div>

            <MatrixPreview
              width={matrixWidth}
              height={matrixHeight}
              powerOn={powerOn}
              brightness={brightness}
              orientation={orientation}
              mode={previewMode}
              text={text}
              textColor={textColor}
              textBgColor={textBgColor}
              textAnimation={textAnimation}
              textSpeed={textSpeed}
              rainbowMode={rainbowMode}
              imageRgba={imageRgba}
              imageVersion={imageVersion}
              clockStyle={clockStyle}
              showDate={showDate}
              format24={format24}
              scoreP1={scoreP1}
              scoreP2={scoreP2}
              rhythmStyle={rhythmStyle}
              rhythmLevels={rhythmLevels}
              interactive={activeTab === 'draw'}
              onPixelPointer={handlePixelPointer}
              onHoverPixel={setHoverCoord}
            />

            {/* Compact clear Liquid Glass hardware bar */}
            <GlassCard variant="clear" padding="16px 18px" radius="24px" intensity={6}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex flex-1 items-center gap-3 min-w-0">
                  <Sun className="h-4 w-4 shrink-0 text-zinc-300" />
                  <div className="flex-1 min-w-0">
                    <GlassSlider
                      aria-label="Board brightness"
                      min={0}
                      max={100}
                      step={1}
                      value={brightness}
                      tint="#f4f4f5"
                      onChange={handleBrightnessChange}
                    />
                  </div>
                  <span className="w-10 text-right font-mono text-xs tabular-nums text-zinc-200 shrink-0">
                    {brightness}%
                  </span>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                  <RotateCw className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                  <GlassSegmented
                    aria-label="Board orientation"
                    size="sm"
                    options={ORIENTATION_OPTIONS.map((o) => o.label)}
                    value={orientationIndex}
                    onChange={(idx) => handleOrientationChange(ORIENTATION_OPTIONS[idx].id)}
                  />
                </div>
              </div>
            </GlassCard>

            {reconnecting && (
              <GlassCard
                variant="clear"
                padding="12px 14px"
                radius="20px"
                intensity={5}
                tint="rgba(255, 255, 255, 0.09)"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <RotateCcw className="h-4 w-4 shrink-0 animate-spin text-zinc-200" />
                    <span className="text-xs font-medium text-zinc-100 truncate">
                      Board unplugged — waiting to reconnect &amp; restore ({reconnectAttempt || 1}/5)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <GlassButton
                      type="button"
                      size="sm"
                      variant="clear"
                      onClick={() => {
                        stopAutoReconnect();
                        setConnectOpen(true);
                      }}
                    >
                      Pair
                    </GlassButton>
                    <GlassButton
                      type="button"
                      size="sm"
                      variant="clear"
                      onClick={stopAutoReconnect}
                    >
                      Stop
                    </GlassButton>
                  </div>
                </div>
              </GlassCard>
            )}

            <ScenesBar
              scenes={savedScenes}
              busy={busy || restoring}
              onSaveScene={handleSaveScene}
              onApplyScene={handleApplyScene}
              onDeleteScene={handleDeleteScene}
            />

            {notice && (
              <div role="status" aria-live="polite" className="ipx-toast-enter">
                <GlassCard
                  variant="clear"
                  padding="11px 14px"
                  radius="18px"
                  intensity={5}
                  tint={
                    notice.tone === 'err'
                      ? 'rgba(255, 79, 94, 0.2)'
                      : notice.tone === 'ok'
                        ? 'rgba(48, 209, 88, 0.14)'
                        : 'rgba(255, 255, 255, 0.08)'
                  }
                >
                  <div className="flex items-center gap-2.5 text-xs font-medium text-zinc-100">
                    {notice.tone === 'err' ? (
                      <AlertCircle className="h-4 w-4 shrink-0 text-red-300" />
                    ) : notice.tone === 'ok' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                    ) : (
                      <Info className="h-4 w-4 shrink-0 text-zinc-200" />
                    )}
                    <span>{notice.text}</span>
                  </div>
                </GlassCard>
              </div>
            )}
          </section>

          {/* Right column: clear Liquid Glass Active Control Panel */}
          <section className="lg:col-span-6">
            <GlassCard variant="clear" padding="24px" radius="28px" intensity={6}>
              <div key={activeTab} className="ipx-panel-enter space-y-5">
                <div className="border-b border-white/10 pb-3.5">
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
                    {activeTab === 'text' && 'Text Display'}
                    {activeTab === 'draw' && 'Pixel Canvas'}
                    {activeTab === 'clock' && 'Clock'}
                    {activeTab === 'modes' && 'Modes & Slots'}
                    {activeTab === 'device' && 'Device & APK Build'}
                  </h1>
                </div>

            {activeTab === 'text' && (
              <TextTab
                text={text}
                onTextChange={(v) => {
                  setText(v);
                  setPreviewMode('text');
                }}
                color={textColor}
                onColorChange={setTextColor}
                bgColor={textBgColor}
                onBgColorChange={setTextBgColor}
                animation={textAnimation}
                onAnimationChange={(v) => {
                  setTextAnimation(v);
                  setPreviewMode('text');
                }}
                speed={textSpeed}
                onSpeedChange={setTextSpeed}
                rainbowMode={rainbowMode}
                onRainbowModeChange={setRainbowMode}
                saveSlot={textSaveSlot}
                onSaveSlotChange={setTextSaveSlot}
                matrixWidth={matrixWidth}
                matrixHeight={matrixHeight}
                busy={busy}
                onSend={handleSendText}
              />
            )}

            {activeTab === 'draw' && (
              <DrawTab
                tool={drawTool}
                onToolChange={setDrawTool}
                brushColor={brushColor}
                onBrushColorChange={setBrushColor}
                liveSync={liveSync}
                onLiveSyncChange={handleToggleLiveSync}
                fitMode={fitMode}
                onFitModeChange={(nextFit) => {
                  setLastCropParams(null);
                  setFitMode(nextFit);
                }}
                scaleQuality={scaleQuality}
                onScaleQualityChange={setScaleQuality}
                sendMethod={sendMethod}
                onSendMethodChange={setSendMethod}
                imgBrightness={imgBrightness}
                onImgBrightnessChange={setImgBrightness}
                imgContrast={imgContrast}
                onImgContrastChange={setImgContrast}
                hasUploadedSource={Boolean(lastUploadedFile)}
                isAnimatedGif={Boolean(lastUploadedGif)}
                imageReport={imageReport}
                saveSlot={imageSaveSlot}
                onSaveSlotChange={setImageSaveSlot}
                hoverCoord={hoverCoord}
                savedDrawings={savedDrawings}
                canUndo={undoStack.length > 0}
                canRedo={redoStack.length > 0}
                busy={busy}
                sendProgress={sendProgress}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onFlipX={handleFlipX}
                onFlipY={handleFlipY}
                onShift={handleShift}
                onInvert={handleInvert}
                onRecrop={handleRecrop}
                onExportPng={handleExportPng}
                onClear={handleClearCanvas}
                onStampSprite={handleStampSprite}
                onGenerateRandom={handleGenerateRandom}
                onUploadFile={handleUploadFile}
                onSendDrawing={handleSendDrawing}
                onSaveDrawing={handleSaveDrawing}
                onLoadDrawing={handleLoadDrawing}
                onDeleteDrawing={handleDeleteDrawing}
              />
            )}

            {activeTab === 'clock' && (
              <ClockTab
                clockStyle={clockStyle}
                onClockStyleChange={(st) => {
                  setClockStyle(st);
                  setPreviewMode('clock');
                }}
                showDate={showDate}
                onShowDateChange={setShowDate}
                format24={format24}
                onFormat24Change={setFormat24}
                scoreP1={scoreP1}
                scoreP2={scoreP2}
                onScoreChange={handleScoreChange}
                busy={busy}
                onApplyClock={handleApplyClock}
                onSyncTime={handleSyncTime}
                onTimerAction={handleTimerAction}
                onApplyScores={handleApplyScores}
              />
            )}

            {activeTab === 'modes' && (
              <ModesTab
                rhythmStyle={rhythmStyle}
                onRhythmStyleChange={(st) => {
                  setRhythmStyle(st);
                  setPreviewMode('rhythm');
                }}
                rhythmLevels={rhythmLevels}
                onRhythmLevelsChange={(lvls) => {
                  setRhythmLevels(lvls);
                  setPreviewMode('rhythm');
                }}
                funMode={funMode}
                onFunModeToggle={handleFunModeToggle}
                slotInput={slotInput}
                onSlotInputChange={setSlotInput}
                busy={busy}
                onSendRhythm={handleSendRhythm}
                onSendRhythm2={handleSendRhythm2}
                onShowSlot={async (n) => {
                  const ok = await execute(showSlotPlan(n));
                  if (ok) recordSnapshot({ kind: 'slot', slot: n });
                }}
                onDeleteSlot={(n) => execute(deleteSlotPlan(n))}
                onClearRom={() => execute(clearRomPlan())}
              />
            )}

            {activeTab === 'device' && (
              <DeviceTab
                connected={connected}
                transportKind={transportCaps.kind}
                nativeAvailable={transportCaps.nativeAvailable}
                webBluetoothAvailable={transportCaps.webBluetoothAvailable}
                deviceName={deviceName}
                deviceInfo={deviceInfo}
                lastDeviceName={lastDeviceName}
                matrixWidth={matrixWidth}
                matrixHeight={matrixHeight}
                onMatrixSizeChange={resizeMatrix}
                writeWithResponse={writeWithResponse}
                onWriteWithResponseChange={setWriteWithResponse}
                autoRestore={autoRestore}
                onAutoRestoreChange={setAutoRestore}
                autoReconnect={autoReconnect}
                onAutoReconnectChange={setAutoReconnect}
                syncClockOnConnect={syncClockOnConnect}
                onSyncClockOnConnectChange={setSyncClockOnConnect}
                lastSnapshot={lastSnapshot}
                restoring={restoring}
                onRestoreNow={() => {
                  if (lastSnapshot) {
                    restoreBoardSnapshot(lastSnapshot, {
                      syncUi: true,
                      syncClock: syncClockOnConnect,
                    });
                  }
                }}
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
                glassTierPref={glassTierPref}
                activeGlassTier={activeGlassTier}
                glassDetection={glassDetection}
                onGlassTierPrefChange={setGlassTierPref}
                logs={logs}
                onClearLogs={() => setLogs([])}
                onOpenConnect={() => setConnectOpen(true)}
                onDisconnect={handleDisconnect}
              />
            )}
              </div>
            </GlassCard>
          </section>
        </div>
      </main>

      {/* Mobile floating clear Liquid Glass tab bar (<= 15% sticky height cap) */}
      <div className="fixed bottom-2.5 left-3 right-3 z-30 flex justify-center pb-safe md:hidden pointer-events-none">
        <div className="pointer-events-auto w-full max-w-sm">
          <GlassNav
            aria-label="Mobile navigation"
            items={navItems}
            activeIndex={activeTabIndex}
            onChange={(idx) => handleSelectTab(NAV_TABS[idx].id)}
            intensity={6}
            style={{ width: '100%' }}
          />
        </div>
      </div>

      <ConnectModal
        open={connectOpen}
        session={sessionRef.current}
        nativeAvailable={transportCaps.nativeAvailable}
        webBluetoothAvailable={transportCaps.webBluetoothAvailable}
        onClose={() => setConnectOpen(false)}
        onConnectedNative={handleConnectedNative}
        onConnectWebBluetooth={handleConnectWebBluetooth}
      />

      <ImageCropModal
        open={cropModalOpen}
        file={pendingCropFile}
        matrixWidth={matrixWidth}
        matrixHeight={matrixHeight}
        initialCrop={pendingCropFile && pendingCropFile === lastUploadedFile ? lastCropParams : null}
        onCancel={() => {
          setCropModalOpen(false);
          setPendingCropFile(null);
        }}
        onSkipFit={handleSkipCropFit}
        onApply={handleApplyCrop}
      />
    </div>
  );
}
