import { useEffect, useRef } from 'react';
import { TextAnimation } from '../ipixel/constants';
import { parseColoredText } from '../ipixel/protocol';

export type PreviewMode = 'text' | 'image' | 'clock' | 'scoreboard' | 'rhythm' | 'off';

export interface MatrixPreviewProps {
  width: number;
  height: number;
  powerOn: boolean;
  brightness: number;
  orientation: number;
  mode: PreviewMode;
  text: string;
  textColor: string;
  textBgColor: string | null;
  textAnimation: TextAnimation;
  textSpeed: number;
  rainbowMode: number;
  imageRgba: Uint8ClampedArray;
  imageVersion: number;
  clockStyle: number;
  showDate: boolean;
  format24: boolean;
  scoreP1: number;
  scoreP2: number;
  rhythmStyle: number;
  rhythmLevels: number[];
  interactive?: boolean;
  onPixelPointer?: (x: number, y: number, isStart: boolean) => void;
  onHoverPixel?: (pos: { x: number; y: number } | null) => void;
}

const RAINBOW_HUES = [0, 35, 60, 120, 185, 220, 275, 320];

function rainbowColorAt(offset: number, mode: number, phase: number): string {
  if (mode <= 0) return '#ffffff';
  const shift = mode * 45 + phase * 60 + offset * (mode % 2 === 0 ? 18 : 10);
  const hue = ((shift % 360) + 360) % 360;
  return `hsl(${hue}, 95%, 60%)`;
}

export function MatrixPreview({
  width,
  height,
  powerOn,
  brightness,
  orientation,
  mode,
  text,
  textColor,
  textBgColor,
  textAnimation,
  textSpeed,
  rainbowMode,
  imageRgba,
  imageVersion,
  clockStyle,
  showDate,
  format24,
  scoreP1,
  scoreP2,
  rhythmStyle,
  rhythmLevels,
  interactive = false,
  onPixelPointer,
  onHoverPixel,
}: MatrixPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const rotatedRef = useRef<HTMLCanvasElement | null>(null);
  const maskRef = useRef<HTMLCanvasElement | null>(null);
  const maskKeyRef = useRef('');
  const drawingRef = useRef(false);
  const lastCellRef = useRef<string | null>(null);
  const dirtyRef = useRef(true);

  const stateRef = useRef({
    width,
    height,
    powerOn,
    brightness,
    orientation,
    mode,
    text,
    textColor,
    textBgColor,
    textAnimation,
    textSpeed,
    rainbowMode,
    imageRgba,
    imageVersion,
    clockStyle,
    showDate,
    format24,
    scoreP1,
    scoreP2,
    rhythmStyle,
    rhythmLevels,
  });

  stateRef.current = {
    width,
    height,
    powerOn,
    brightness,
    orientation,
    mode,
    text,
    textColor,
    textBgColor,
    textAnimation,
    textSpeed,
    rainbowMode,
    imageRgba,
    imageVersion,
    clockStyle,
    showDate,
    format24,
    scoreP1,
    scoreP2,
    rhythmStyle,
    rhythmLevels,
  };
  dirtyRef.current = true;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!offscreenRef.current) offscreenRef.current = document.createElement('canvas');
    if (!rotatedRef.current) rotatedRef.current = document.createElement('canvas');
    if (!maskRef.current) maskRef.current = document.createElement('canvas');

    const off = offscreenRef.current;
    const rot = rotatedRef.current;
    const mask = maskRef.current;
    const octx = off.getContext('2d');
    const rctx = rot.getContext('2d');
    const mctx = mask.getContext('2d');
    if (!octx || !rctx || !mctx) return;

    let timerId = 0;
    let disposed = false;
    let frameTime = 0;
    let lastTs = performance.now();
    let lastClockSec = -1;

    const ensureMask = (cssW: number, cssH: number, w: number, h: number, cell: number, ox: number, oy: number) => {
      const key = `${cssW}x${cssH}:${w}x${h}`;
      if (maskKeyRef.current === key) return;
      maskKeyRef.current = key;
      mask.width = cssW;
      mask.height = cssH;

      // Paint matte black bezel everywhere, then punch rounded LED holes with destination-out
      mctx.globalCompositeOperation = 'source-over';
      mctx.fillStyle = '#07080a';
      mctx.fillRect(0, 0, cssW, cssH);

      const gap = cell > 6 ? 1.5 : cell > 3 ? 0.9 : 0.4;
      const diodeSize = Math.max(1, cell - gap);
      const radius = cell > 5 ? Math.min(diodeSize * 0.28, 2.8) : 0;

      mctx.globalCompositeOperation = 'destination-out';
      mctx.fillStyle = '#000000';
      if (radius > 0.5) {
        mctx.beginPath();
        for (let y = 0; y < h; y++) {
          const py = oy + y * cell + gap / 2;
          for (let x = 0; x < w; x++) {
            const px = ox + x * cell + gap / 2;
            mctx.roundRect(px, py, diodeSize, diodeSize, radius);
          }
        }
        mctx.fill();
      } else {
        for (let y = 0; y < h; y++) {
          const py = oy + y * cell + gap / 2;
          for (let x = 0; x < w; x++) {
            const px = ox + x * cell + gap / 2;
            mctx.fillRect(px, py, diodeSize, diodeSize);
          }
        }
      }
      mctx.globalCompositeOperation = 'source-over';
    };

    const renderOnce = (ts: number) => {
      if (disposed) return;
      const s = stateRef.current;
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;

      const isAnimatedText =
        s.powerOn &&
        s.mode === 'text' &&
        (s.textAnimation !== TextAnimation.STATIC || s.rainbowMode > 0);
      const nowSec = Math.floor(Date.now() / 1000);
      const clockTicked = s.powerOn && s.mode === 'clock' && nowSec !== lastClockSec;

      if (!dirtyRef.current && !isAnimatedText && !clockTicked) {
        return;
      }

      if (isAnimatedText) frameTime += dt;
      if (s.mode === 'clock') lastClockSec = nowSec;
      dirtyRef.current = false;

      const w = Math.max(16, s.width);
      const h = Math.max(8, s.height);

      if (off.width !== w || off.height !== h) {
        off.width = w;
        off.height = h;
      }
      if (rot.width !== w || rot.height !== h) {
        rot.width = w;
        rot.height = h;
      }

      // 1. Render logical matrix content onto tiny offscreen canvas
      octx.clearRect(0, 0, w, h);
      octx.fillStyle = '#15181e'; // subtle unlit diode color
      octx.fillRect(0, 0, w, h);

      if (s.powerOn && s.mode !== 'off') {
        if (s.mode === 'image') {
          if (s.imageRgba.length === w * h * 4) {
            const temp = new Uint8ClampedArray(s.imageRgba);
            // Dark transparent pixels show unlit LED matrix tone
            for (let i = 0; i < temp.length; i += 4) {
              if (temp[i + 3] < 20 || (temp[i] < 10 && temp[i + 1] < 10 && temp[i + 2] < 10)) {
                temp[i] = 21;
                temp[i + 1] = 24;
                temp[i + 2] = 30;
                temp[i + 3] = 255;
              } else {
                temp[i + 3] = 255;
              }
            }
            octx.putImageData(new ImageData(temp, w, h), 0, 0);
          }
        } else if (s.mode === 'text') {
          if (s.textBgColor) {
            octx.fillStyle = s.textBgColor;
            octx.fillRect(0, 0, w, h);
          }
          const { cleanText, charColors } = parseColoredText(s.text || ' ', s.textColor);
          const fontSize =
            h <= 20 ? Math.max(10, Math.round(h * 0.78)) : Math.max(11, Math.round(h * 0.56));
          octx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
          octx.textBaseline = 'middle';
          octx.textAlign = 'left';

          const charWidths = [...cleanText].map((ch) => Math.max(4, octx.measureText(ch).width));
          const totalW = charWidths.reduce((a, b) => a + b, 0);
          const speedFactor = 0.25 + (s.textSpeed / 100) * 1.4;
          const phase = frameTime * speedFactor;

          let baseX = Math.round((w - totalW) / 2);
          let baseY = h / 2 + 0.5;
          let globalAlpha = 1;

          if (s.textAnimation === TextAnimation.SCROLL_LEFT) {
            const span = w + totalW + 8;
            baseX = w - ((phase * 22) % span);
          } else if (s.textAnimation === TextAnimation.SCROLL_RIGHT) {
            const span = w + totalW + 8;
            baseX = -totalW + ((phase * 22) % span);
          } else if (s.textAnimation === TextAnimation.SCROLL_UP) {
            const span = h + fontSize + 6;
            baseY = h + fontSize / 2 - ((phase * 15) % span);
          } else if (s.textAnimation === TextAnimation.SCROLL_DOWN) {
            const span = h + fontSize + 6;
            baseY = -fontSize / 2 + ((phase * 15) % span);
          } else if (s.textAnimation === TextAnimation.BLINK) {
            globalAlpha = Math.sin(phase * 10) > -0.15 ? 1 : 0.1;
          } else if (s.textAnimation === TextAnimation.FADE) {
            globalAlpha = 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(phase * 4.5));
          }

          octx.save();
          octx.globalAlpha = globalAlpha;
          let cursorX = baseX;
          for (let i = 0; i < cleanText.length; i++) {
            octx.fillStyle =
              s.rainbowMode > 0
                ? rainbowColorAt(i, s.rainbowMode, phase)
                : `#${charColors[i] ?? 'ffffff'}`;
            octx.fillText(cleanText[i], Math.round(cursorX), Math.round(baseY));
            cursorX += charWidths[i];
          }
          octx.restore();

          if (s.textAnimation === TextAnimation.LASER) {
            const beamX = Math.floor(w - 1 - ((phase * 28) % w));
            octx.fillStyle = 'rgba(255,255,255,0.75)';
            octx.fillRect(beamX, 0, 1, h);
          } else if (s.textAnimation === TextAnimation.SNOWFLAKE) {
            octx.fillStyle = '#e2e8f0';
            for (let i = 0; i < 8; i++) {
              const sx = (i * 11 + Math.floor(phase * 5)) % w;
              const sy = Math.floor((phase * 8 + i * 7) % h);
              octx.fillRect(sx, sy, 1, 1);
            }
          }
        } else if (s.mode === 'clock') {
          const now = new Date();
          let hrs = now.getHours();
          const mins = String(now.getMinutes()).padStart(2, '0');
          if (!s.format24) hrs = hrs % 12 || 12;
          const hStr = String(hrs).padStart(2, '0');
          const blinkColon = now.getSeconds() % 2 === 0 || s.clockStyle === 2;
          const timeText = `${hStr}${blinkColon ? ':' : ' '}${mins}`;

          const accentPalette = [
            '#f97316',
            '#f3f4f6',
            '#38bdf8',
            '#fbbf24',
            '#4ade80',
            '#fb7185',
            '#f59e0b',
            '#a78bfa',
            '#22d3ee',
          ];
          const color = accentPalette[s.clockStyle % accentPalette.length];

          if (s.clockStyle === 3) {
            octx.strokeStyle = color;
            octx.lineWidth = 1;
            octx.strokeRect(0.5, 0.5, w - 1, h - 1);
          }

          const hasDateLine = s.showDate && h >= 20;
          const mainSize = hasDateLine
            ? Math.max(9, Math.round(h * 0.44))
            : Math.max(9, Math.round(h * 0.65));
          octx.font = `700 ${mainSize}px "JetBrains Mono", monospace`;
          octx.fillStyle = color;
          octx.textAlign = 'center';
          octx.textBaseline = 'middle';
          octx.fillText(timeText, w / 2, hasDateLine ? h * 0.38 : h * 0.52);

          if (hasDateLine) {
            const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
            const dateStr = `${String(now.getDate()).padStart(2, '0')} ${months[now.getMonth()]}`;
            octx.font = `600 ${Math.max(7, Math.round(h * 0.25))}px "JetBrains Mono", monospace`;
            octx.fillStyle = '#9ca3af';
            octx.fillText(dateStr, w / 2, h * 0.76);
          }
        } else if (s.mode === 'scoreboard') {
          const scoreSize = Math.max(11, Math.round(h * 0.62));
          octx.font = `700 ${scoreSize}px "JetBrains Mono", monospace`;
          octx.textBaseline = 'middle';
          octx.textAlign = 'center';

          octx.fillStyle = '#38bdf8';
          octx.fillText(String(s.scoreP1).padStart(2, '0'), w * 0.25, h * 0.52);
          octx.fillStyle = '#64748b';
          octx.fillText(':', w * 0.5, h * 0.48);
          octx.fillStyle = '#f97316';
          octx.fillText(String(s.scoreP2).padStart(2, '0'), w * 0.75, h * 0.52);

          octx.fillStyle = '#252b34';
          octx.fillRect(Math.floor(w / 2), 2, 1, h - 4);
        } else if (s.mode === 'rhythm') {
          const bars = 11;
          const gap = 1;
          const barW = Math.max(1, Math.floor((w - gap * (bars - 1)) / bars));
          const totalBarsW = bars * barW + (bars - 1) * gap;
          const startX = Math.floor((w - totalBarsW) / 2);

          for (let i = 0; i < bars; i++) {
            const level = Math.max(0, Math.min(15, s.rhythmLevels[i] ?? 0));
            const barH = Math.max(0, Math.round((level / 15) * h));
            const bx = startX + i * (barW + gap);
            const color = `hsl(${RAINBOW_HUES[i % RAINBOW_HUES.length]}, 92%, 58%)`;

            if (s.rhythmStyle === 2) {
              const half = Math.max(1, Math.round(barH / 2));
              const mid = Math.floor(h / 2);
              octx.fillStyle = color;
              octx.fillRect(bx, mid - half, barW, half * 2);
            } else if (s.rhythmStyle === 4) {
              for (let y = h - 1; y >= h - barH; y -= 2) {
                octx.fillStyle = y < h * 0.28 ? '#ef4444' : y < h * 0.58 ? '#facc15' : '#22c55e';
                octx.fillRect(bx, y, barW, 1);
              }
            } else if (s.rhythmStyle === 0 || s.rhythmStyle === 1) {
              for (let y = 0; y < barH; y++) {
                const py = h - 1 - y;
                octx.fillStyle = py < h * 0.25 ? '#ef4444' : py < h * 0.55 ? '#f97316' : '#22c55e';
                octx.fillRect(bx, py, barW, 1);
              }
              if (s.rhythmStyle === 1 && barH > 0) {
                octx.fillStyle = '#ffffff';
                octx.fillRect(bx, Math.max(0, h - barH - 1), barW, 1);
              }
            } else {
              octx.fillStyle = color;
              octx.fillRect(bx, h - barH, barW, barH);
            }
          }
        }
      }

      // 2. Apply rotation onto rotated canvas
      rctx.save();
      rctx.fillStyle = '#15181e';
      rctx.fillRect(0, 0, w, h);
      rctx.translate(w / 2, h / 2);
      rctx.rotate((s.orientation * Math.PI) / 2);
      rctx.drawImage(off, -w / 2, -h / 2, w, h);
      rctx.restore();

      // 3. Draw scaled crisp LED pixels + single cached bezel mask pass
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(200, Math.floor(rect.width));
      const cssH = Math.max(96, Math.floor(rect.height));

      if (canvas.width !== cssW || canvas.height !== cssH) {
        canvas.width = cssW;
        canvas.height = cssH;
      }

      const pad = 10;
      const innerW = cssW - pad * 2;
      const innerH = cssH - pad * 2;
      const cell = Math.min(innerW / w, innerH / h);
      const gridW = cell * w;
      const gridH = cell * h;
      const offsetX = Math.floor((cssW - gridW) / 2);
      const offsetY = Math.floor((cssH - gridH) / 2);

      ensureMask(cssW, cssH, w, h, cell, offsetX, offsetY);

      ctx.fillStyle = '#15181e';
      ctx.fillRect(0, 0, cssW, cssH);

      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = s.powerOn ? 0.25 + (s.brightness / 100) * 0.75 : 0.12;
      ctx.drawImage(rot, offsetX, offsetY, Math.ceil(gridW), Math.ceil(gridH));
      ctx.globalAlpha = 1;

      // Single fast blit of pre-rendered rounded diode mask
      ctx.drawImage(mask, 0, 0);
    };

    const scheduleNext = () => {
      if (disposed) return;
      if (timerId) {
        window.clearTimeout(timerId);
        timerId = 0;
      }
      const s = stateRef.current;
      const isAnimatedText =
        s.powerOn &&
        s.mode === 'text' &&
        (s.textAnimation !== TextAnimation.STATIC || s.rainbowMode > 0);
      if (isAnimatedText) {
        timerId = window.setTimeout(() => {
          renderOnce(performance.now());
          scheduleNext();
        }, 55);
      } else if (s.powerOn && s.mode === 'clock') {
        // Align wakeup precisely to the next wall-clock second (saves ~95% CPU/GPU vs 18-60fps)
        const msUntilNextSec = Math.max(120, 1000 - (Date.now() % 1000) + 16);
        timerId = window.setTimeout(() => {
          renderOnce(performance.now());
          scheduleNext();
        }, msUntilNextSec);
      }
    };

    // Initial synchronous paint + smart mode-aware wakeup
    renderOnce(performance.now());
    scheduleNext();

    const ro = new ResizeObserver(() => {
      maskKeyRef.current = '';
      dirtyRef.current = true;
      renderOnce(performance.now());
    });
    ro.observe(canvas);

    // Expose instant wake callback when props change (avoids polling when idle)
    const wakeHandler = () => {
      renderOnce(performance.now());
      scheduleNext();
    };
    (canvas as HTMLCanvasElement & { __ipxWake?: () => void }).__ipxWake = wakeHandler;

    return () => {
      disposed = true;
      if (timerId) window.clearTimeout(timerId);
      delete (canvas as HTMLCanvasElement & { __ipxWake?: () => void }).__ipxWake;
      ro.disconnect();
    };
  }, []);

  // Immediately repaint and reschedule whenever relevant state props update
  useEffect(() => {
    const canvas = canvasRef.current as (HTMLCanvasElement & { __ipxWake?: () => void }) | null;
    canvas?.__ipxWake?.();
  }, [
    width,
    height,
    powerOn,
    brightness,
    orientation,
    mode,
    text,
    textColor,
    textBgColor,
    textAnimation,
    textSpeed,
    rainbowMode,
    imageRgba,
    imageVersion,
    clockStyle,
    showDate,
    format24,
    scoreP1,
    scoreP2,
    rhythmStyle,
    rhythmLevels,
  ]);

  const getCellFromEvent = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const pad = 10;
    const innerW = rect.width - pad * 2;
    const innerH = rect.height - pad * 2;
    const cell = Math.min(innerW / width, innerH / height);
    const gridW = cell * width;
    const gridH = cell * height;
    const offsetX = Math.floor((rect.width - gridW) / 2);
    const offsetY = Math.floor((rect.height - gridH) / 2);

    const cx = e.clientX - rect.left - offsetX;
    const cy = e.clientY - rect.top - offsetY;
    const x = Math.floor(cx / cell);
    const y = Math.floor(cy / cell);
    if (x < 0 || x >= width || y < 0 || y >= height) return null;
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !onPixelPointer) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pos = getCellFromEvent(e);
    if (pos) {
      lastCellRef.current = `${pos.x},${pos.y}`;
      onPixelPointer(pos.x, pos.y, true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = getCellFromEvent(e);
    onHoverPixel?.(pos);
    if (!interactive || !onPixelPointer || !drawingRef.current || !pos) return;
    const key = `${pos.x},${pos.y}`;
    if (key !== lastCellRef.current) {
      lastCellRef.current = key;
      onPixelPointer(pos.x, pos.y, false);
    }
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastCellRef.current = null;
  };

  const aspectRatio = `${width} / ${Math.max(height, Math.round(width * 0.25))}`;

  const glowOpacity = powerOn ? Math.max(0.12, Math.min(0.45, brightness / 100 * 0.45)) : 0;

  return (
    <div className="relative w-full">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-3 rounded-[30px] transition-opacity duration-500"
        style={{
          opacity: glowOpacity,
          background:
            'radial-gradient(72% 78% at 50% 50%, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.06) 44%, rgba(255, 255, 255, 0.015) 68%, transparent 86%)',
        }}
      />
      <div
        className="relative w-full overflow-hidden rounded-[22px] border border-white/18 bg-[#050506] shadow-[0_20px_50px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.18)] transition-shadow duration-300"
        style={{ aspectRatio, maxHeight: '380px', minHeight: '148px' }}
      >
      <canvas
        ref={canvasRef}
        data-testid="matrix-canvas"
        aria-label={`LED matrix preview ${width} by ${height}`}
        className={`h-full w-full block ${interactive ? 'cursor-crosshair touch-none' : 'cursor-default'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          drawingRef.current = false;
          lastCellRef.current = null;
          onHoverPixel?.(null);
        }}
      />
      </div>
    </div>
  );
}
