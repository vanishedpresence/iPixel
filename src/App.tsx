import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Bluetooth,
  Clock,
  Paintbrush,
  Power,
  RotateCw,
  SlidersHorizontal,
  Sun,
  Type,
  Unplug,
} from 'lucide-react';
import {
  detectAvailableTransport,
  IPixelBleSession,
  type CommandLogEntry,
  type DiscoveredDevice,
} from './ipixel/bleTransport';
import {
  buildTextSendPlan,
  generateRandhashRgba,
  processImageFileToMatrix,
  renderRgbaToPngBytes,
  type FitMode,
  type ScaleQuality,
} from './ipixel/bitmapFont';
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
import { loadPrefs, savePrefs, type SavedDrawing } from './ipixel/storage';
import { ClockTab } from './components/ClockTab';
import { ConnectModal } from './components/ConnectModal';
import { DeviceTab } from './components/DeviceTab';
import { DrawTab, type DrawTool, type SendMethod } from './components/DrawTab';
import { MatrixPreview, type PreviewMode } from './components/MatrixPreview';
import { ModesTab } from './components/ModesTab';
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
  const [writeWithResponse, setWriteWithResponse] = useState(initialPrefs.writeWithResponse);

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
  const [brushColor, setBrushColor] = useState('#f97316');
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
  const [imageVersion, setImageVersion] = useState(0);
  const [lastUploadedFile, setLastUploadedFile] = useState<File | null>(null);
  const [lastUploadedGif, setLastUploadedGif] = useState<Uint8Array | null>(null);
  const [imageReport, setImageReport] = useState<string | null>(null);
  const [sendProgress, setSendProgress] = useState<string | null>(null);
  const [savedDrawings, setSavedDrawings] = useState<SavedDrawing[]>(initialPrefs.savedDrawings);

  // Clock & Scoreboard state
  const [clockStyle, setClockStyle] = useState(0);
  const [showDate, setShowDate] = useState(true);
  const [format24, setFormat24] = useState(true);
  const [scoreP1, setScoreP1] = useState(12);
  const [scoreP2, setScoreP2] = useState(8);

  // Rhythm & slots state
  const [rhythmStyle, setRhythmStyle] = useState(0);
  const [rhythmLevels, setRhythmLevels] = useState<number[]>([4, 7, 11, 14, 10, 6, 9, 13, 8, 5, 3]);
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

  useEffect(() => {
    const session = sessionRef.current;
    if (!session) return;
    session.setOnDisconnect(() => {
      setConnected(false);
      setDeviceName(null);
      setDeviceInfo(null);
      showNotice('Bluetooth device disconnected.', 'err');
    });
    return () => {
      session.setOnDisconnect(null);
    };
  }, [showNotice]);

  useEffect(() => {
    sessionRef.current?.setWriteWithResponse(writeWithResponse);
  }, [writeWithResponse]);

  // Persist lightweight prefs
  useEffect(() => {
    savePrefs({
      matrixWidth,
      matrixHeight,
      brightness,
      orientation,
      writeWithResponse,
      lastText: text,
      lastColor: textColor,
      lastDeviceName: deviceName ?? '',
      savedDrawings,
    });
  }, [matrixWidth, matrixHeight, brightness, orientation, writeWithResponse, text, textColor, deviceName, savedDrawings]);

  // Resize drawing buffer when matrix dimensions change
  const resizeMatrix = useCallback((nextW: number, nextH: number) => {
    setMatrixWidth(nextW);
    setMatrixHeight(nextH);
    setLastUploadedGif(null);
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

  // Connect handlers
  const handleConnectedNative = async (device: DiscoveredDevice) => {
    const info = await sessionRef.current!.connectNative(device);
    setConnected(true);
    setDeviceName(device.name);
    setDeviceInfo(info);
    resizeMatrix(info.width, info.height);
    showNotice(`Connected to ${device.name} (${info.width}×${info.height})`, 'ok');
  };

  const handleConnectWebBluetooth = async (acceptAll: boolean) => {
    const { deviceName: name, deviceInfo: info } =
      await sessionRef.current!.connectWebBluetooth(acceptAll);
    setConnected(true);
    setDeviceName(name);
    setDeviceInfo(info);
    resizeMatrix(info.width, info.height);
    showNotice(`Connected to ${name} (${info.width}×${info.height})`, 'ok');
  };

  const handleDisconnect = async () => {
    await sessionRef.current?.disconnect();
    setConnected(false);
    setDeviceName(null);
    setDeviceInfo(null);
    showNotice('Disconnected from board.', 'info');
  };

  // Hardware quick controls
  const handleTogglePower = () => {
    const next = !powerOn;
    setPowerOn(next);
    execute(setPowerPlan(next));
  };

  const brightnessTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleBrightnessChange = (val: number) => {
    setBrightness(val);
    if (brightnessTimerRef.current) clearTimeout(brightnessTimerRef.current);
    brightnessTimerRef.current = setTimeout(() => {
      execute(setBrightnessPlan(val), { silent: !connected });
    }, 140);
  };

  const handleOrientationChange = (val: number) => {
    setOrientation(val);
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
      await execute(plan);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err), 'err');
    }
  };

  // Interactive pixel draw
  const handlePixelPointer = (x: number, y: number) => {
    setPreviewMode('image');
    setLastUploadedGif(null);

    if (drawTool === 'eyedropper') {
      const idx = (y * matrixWidth + x) * 4;
      const r = imageRgba[idx] ?? 0;
      const g = imageRgba[idx + 1] ?? 0;
      const b = imageRgba[idx + 2] ?? 0;
      const hex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
      setBrushColor(hex);
      setDrawTool('brush');
      showNotice(`Picked color ${hex.toUpperCase()}`, 'info');
      return;
    }

    const [r, g, b] = drawTool === 'eraser' ? [0, 0, 0] : parseHexColor(brushColor);
    const nextHex =
      drawTool === 'eraser'
        ? '000000'
        : [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');

    setImageRgba((prev) => {
      const copy = new Uint8ClampedArray(prev);
      const idx = (y * matrixWidth + x) * 4;
      copy[idx] = r;
      copy[idx + 1] = g;
      copy[idx + 2] = b;
      copy[idx + 3] = drawTool === 'eraser' ? 0 : 255;
      return copy;
    });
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
    setLastUploadedFile(null);
    setLastUploadedGif(null);
    setImageReport(null);
    setImageRgba(createEmptyRgba(matrixWidth, matrixHeight));
    setImageVersion((v) => v + 1);
    setPreviewMode('image');
  };

  const handleStampSprite = (sprite: PixelSprite) => {
    setLastUploadedFile(null);
    setLastUploadedGif(null);
    setImageReport(null);
    setImageRgba(stampSpriteToRgba(sprite, matrixWidth, matrixHeight));
    setImageVersion((v) => v + 1);
    setPreviewMode('image');
  };

  const handleGenerateRandom = () => {
    setLastUploadedFile(null);
    setLastUploadedGif(null);
    const { rgba, hashLabel } = generateRandhashRgba(matrixWidth, matrixHeight);
    setImageRgba(rgba);
    setImageVersion((v) => v + 1);
    setImageReport(`Generated blur art (${hashLabel}) → ${matrixWidth}×${matrixHeight} 24-bit RGB PNG`);
    setPreviewMode('image');
  };

  const applyUploadedFile = useCallback(
    async (
      file: File,
      nextFit: FitMode,
      nextQuality: ScaleQuality,
      nextBright: number,
      nextContrast: number,
      resetAdjust = false
    ) => {
      try {
        const b = resetAdjust ? 0 : nextBright;
        const c = resetAdjust ? 0 : nextContrast;
        if (resetAdjust) {
          setImgBrightness(0);
          setImgContrast(0);
        }
        const res = await processImageFileToMatrix(
          file,
          matrixWidth,
          matrixHeight,
          nextFit,
          nextQuality,
          b,
          c
        );
        setLastUploadedFile(file);
        setImageRgba(res.rgba);
        setImageVersion((v) => v + 1);
        setLastUploadedGif(res.isGif ? res.bytes : null);
        setImageReport(res.report);
        setPreviewMode('image');
        showNotice(`Ready: ${res.isGif ? `${res.frameCount}-frame GIF89a` : '24-bit RGB PNG'}`, 'ok');
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Failed to decode image.', 'err');
      }
    },
    [matrixWidth, matrixHeight, showNotice]
  );

  const handleUploadFile = async (file: File) => {
    await applyUploadedFile(file, fitMode, scaleQuality, 0, 0, true);
  };

  // Re-process currently loaded image when Fit / Scale / Exposure / Contrast changes
  useEffect(() => {
    if (!lastUploadedFile) return;
    const t = setTimeout(() => {
      processImageFileToMatrix(
        lastUploadedFile,
        matrixWidth,
        matrixHeight,
        fitMode,
        scaleQuality,
        imgBrightness,
        imgContrast
      )
        .then((res) => {
          setImageRgba(res.rgba);
          setImageVersion((v) => v + 1);
          setLastUploadedGif(res.isGif ? res.bytes : null);
          setImageReport(res.report);
        })
        .catch(() => {});
    }, 80);
    return () => clearTimeout(t);
  }, [lastUploadedFile, matrixWidth, matrixHeight, fitMode, scaleQuality, imgBrightness, imgContrast]);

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
            applyUploadedFile(file, fitMode, scaleQuality, 0, 0, true);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [applyUploadedFile, fitMode, scaleQuality]);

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
        await execute(plan);
        return;
      }

      const pngBytes = await renderRgbaToPngBytes(matrixWidth, matrixHeight, imageRgba);
      const plan = buildImageSendPlan(pngBytes, false, imageSaveSlot);
      await execute(plan);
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
      await handleUploadFile(file);
    } catch {
      showNotice('Could not load saved drawing.', 'err');
    }
  };

  const handleDeleteDrawing = (id: string) => {
    setSavedDrawings((prev) => prev.filter((d) => d.id !== id));
  };

  // Clock / Score / Timer handlers
  const handleApplyClock = () => {
    setPreviewMode('clock');
    execute(setClockModePlan({ style: clockStyle, showDate, format24 }));
  };

  const handleSyncTime = () => {
    execute(setTimePlan());
  };

  const handleScoreChange = (p1: number, p2: number) => {
    setScoreP1(p1);
    setScoreP2(p2);
    setPreviewMode('scoreboard');
  };

  const handleApplyScores = () => {
    setPreviewMode('scoreboard');
    execute(setScoresPlan(scoreP1, scoreP2));
  };

  const handleTimerAction = (action: TimerAction) => {
    execute(setTimerPlan(action));
  };

  // Rhythm & slot handlers
  const handleSendRhythm = () => {
    setPreviewMode('rhythm');
    execute(setRhythmModePlan(rhythmStyle, rhythmLevels));
  };

  const handleSendRhythm2 = (style: number, speed: number) => {
    setPreviewMode('rhythm');
    execute(setRhythmMode2Plan(style, speed));
  };

  const handleFunModeToggle = (enable: boolean) => {
    setFunMode(enable);
    if (!enable) setLiveSync(false);
    execute(setFunModePlan(enable));
  };

  const statusLabel = connected
    ? deviceName ?? 'Connected'
    : 'Simulator';

  return (
    <div className="min-h-screen bg-[#0d0f12] text-neutral-100 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0d0f12]/90 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-[52px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleSelectTab('text');
            }}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            iPixel
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute -bottom-[15px] left-0 right-0 h-0.5 bg-orange-500" />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => (connected ? handleDisconnect() : setConnectOpen(true))}
            className={`flex min-h-[38px] items-center gap-2 rounded-xl px-4 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              connected
                ? 'bg-[#1b2027] text-neutral-100 hover:bg-[#232933]'
                : 'bg-orange-500 text-neutral-950 hover:bg-orange-400'
            }`}
          >
            {connected ? <Unplug className="h-3.5 w-3.5" /> : <Bluetooth className="h-3.5 w-3.5" />}
            <span>{connected ? 'Disconnect' : 'Connect'}</span>
          </button>
        </div>
      </header>

      {/* Main studio canvas */}
      <main
        id="top"
        className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 sm:px-6 md:pb-12"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10 items-start">
          {/* Left column: Sticky Live LED Matrix Preview + Hardware controls */}
          <section className="space-y-4 lg:col-span-6 lg:sticky lg:top-20">
            <div className="flex items-baseline justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-neutral-400">
                <span
                  aria-hidden="true"
                  className={`inline-block h-2 w-2 rounded-full ${
                    connected ? 'bg-emerald-400' : 'bg-neutral-500'
                  }`}
                />
                <span className={connected ? 'text-emerald-300 font-medium' : 'text-neutral-300 font-medium'}>
                  {statusLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {matrixWidth}×{matrixHeight}
                </span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{previewMode}</span>
              </div>

              <button
                type="button"
                aria-label={powerOn ? 'Turn board off' : 'Turn board on'}
                onClick={handleTogglePower}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                  powerOn
                    ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'bg-[#1b2027] text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                <span>{powerOn ? 'On' : 'Off'}</span>
              </button>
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

            {/* Compact hardware bar: brightness & rotation */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] items-center gap-4 rounded-2xl border border-white/8 bg-[#14171c] px-4 py-3.5">
              <div className="flex items-center gap-3">
                <Sun className="h-4 w-4 shrink-0 text-neutral-400" />
                <input
                  id="global-brightness"
                  type="range"
                  aria-label="Board brightness"
                  min={0}
                  max={100}
                  value={brightness}
                  onChange={(e) => handleBrightnessChange(Number(e.target.value))}
                  className="hw-slider"
                />
                <span className="w-10 text-right font-mono text-xs tabular-nums text-neutral-300">
                  {brightness}%
                </span>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-1.5">
                <RotateCw className="h-3.5 w-3.5 text-neutral-500 mr-1" />
                {ORIENTATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-label={`Rotate ${opt.label}`}
                    onClick={() => handleOrientationChange(opt.id)}
                    className={`min-h-[34px] rounded-lg px-2.5 font-mono text-xs tabular-nums transition-colors ${
                      orientation === opt.id
                        ? 'bg-orange-500 text-neutral-950 font-semibold'
                        : 'bg-[#1b2027] text-neutral-300 hover:bg-[#232933]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {notice && (
              <div
                role="status"
                aria-live="polite"
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  notice.tone === 'err'
                    ? 'border-red-500/30 bg-red-500/10 text-red-300'
                    : notice.tone === 'ok'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-white/10 bg-[#14171c] text-neutral-200'
                }`}
              >
                {notice.text}
              </div>
            )}
          </section>

          {/* Right column: Active Control Panel */}
          <section className="lg:col-span-6 space-y-5">
            <div className="border-b border-white/8 pb-3">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
                {activeTab === 'text' && 'Text Display'}
                {activeTab === 'draw' && 'Pixel Canvas'}
                {activeTab === 'clock' && 'Clock & Scoreboard'}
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
                onFitModeChange={setFitMode}
                scaleQuality={scaleQuality}
                onScaleQualityChange={setScaleQuality}
                sendMethod={sendMethod}
                onSendMethodChange={setSendMethod}
                imgBrightness={imgBrightness}
                onImgBrightnessChange={setImgBrightness}
                imgContrast={imgContrast}
                onImgContrastChange={setImgContrast}
                hasUploadedSource={Boolean(lastUploadedFile)}
                imageReport={imageReport}
                saveSlot={imageSaveSlot}
                onSaveSlotChange={setImageSaveSlot}
                hoverCoord={hoverCoord}
                savedDrawings={savedDrawings}
                busy={busy}
                sendProgress={sendProgress}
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
                onShowSlot={(n) => execute(showSlotPlan(n))}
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
                matrixWidth={matrixWidth}
                matrixHeight={matrixHeight}
                onMatrixSizeChange={resizeMatrix}
                writeWithResponse={writeWithResponse}
                onWriteWithResponseChange={setWriteWithResponse}
                logs={logs}
                onClearLogs={() => setLogs([])}
                onOpenConnect={() => setConnectOpen(true)}
                onDisconnect={handleDisconnect}
              />
            )}
          </section>
        </div>
      </main>

      {/* Mobile fixed bottom navigation bar (thumb zone, compact <=15% cap with header) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/8 bg-[#0d0f12]/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="grid grid-cols-5 h-[56px] items-center">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`flex h-full flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-orange-400' : 'text-neutral-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[11px] font-medium leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ConnectModal
        open={connectOpen}
        session={sessionRef.current}
        nativeAvailable={transportCaps.nativeAvailable}
        webBluetoothAvailable={transportCaps.webBluetoothAvailable}
        onClose={() => setConnectOpen(false)}
        onConnectedNative={handleConnectedNative}
        onConnectWebBluetooth={handleConnectWebBluetooth}
      />
    </div>
  );
}
