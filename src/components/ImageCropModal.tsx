import { useEffect, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
} from 'lucide-react';
import { GlassButton, GlassCard, GlassSlider } from '@zakisheriff/liquid-glass';
import { computeCropRect, type CropParams } from '../ipixel/canvasOps';

interface ImageCropModalProps {
  open: boolean;
  file: File | null;
  matrixWidth: number;
  matrixHeight: number;
  initialCrop?: CropParams | null;
  onCancel: () => void;
  onSkipFit: () => void;
  onApply: (crop: CropParams) => void;
}

const DEFAULT_CROP: CropParams = {
  offsetX: 0,
  offsetY: 0,
  zoom: 1,
  rotation: 0,
  flipX: false,
  flipY: false,
};

export function ImageCropModal({
  open,
  file,
  matrixWidth,
  matrixHeight,
  initialCrop,
  onCancel,
  onSkipFit,
  onApply,
}: ImageCropModalProps) {
  const [crop, setCrop] = useState<CropParams>(initialCrop ?? DEFAULT_CROP);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseOx: number;
    baseOy: number;
  } | null>(null);

  useEffect(() => {
    if (!open || !file) {
      setImgEl(null);
      setError(null);
      return;
    }
    setCrop(initialCrop ?? DEFAULT_CROP);
    setError(null);

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => setImgEl(img);
    img.onerror = () => setError(`Could not preview "${file.name}". You can still click Full Image to try converting.`);
    img.src = url;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, file, initialCrop]);

  // Escape key closes cropper cleanly
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  // Redraw interactive crop viewport + live LED preview canvas
  useEffect(() => {
    if (!open || !imgEl) return;
    const stage = stageCanvasRef.current;
    const mini = previewCanvasRef.current;
    if (!stage) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = stage.clientWidth || 420;
    const cssH = stage.clientHeight || 260;
    stage.width = Math.round(cssW * dpr);
    stage.height = Math.round(cssH * dpr);

    const ctx = stage.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // Subtle dark checkerboard behind transparent PNGs
    ctx.fillStyle = '#0c0c0e';
    ctx.fillRect(0, 0, cssW, cssH);

    const natW = imgEl.naturalWidth || imgEl.width || 1;
    const natH = imgEl.naturalHeight || imgEl.height || 1;
    const { sx, sy, sw, sh, rotW, rotH } = computeCropRect(
      natW,
      natH,
      matrixWidth,
      matrixHeight,
      crop.zoom,
      crop.offsetX,
      crop.offsetY,
      crop.rotation
    );

    // Fit oriented source image inside an offscreen canvas once per draw
    const orient = document.createElement('canvas');
    orient.width = rotW;
    orient.height = rotH;
    const octx = orient.getContext('2d');
    if (!octx) return;
    octx.translate(rotW / 2, rotH / 2);
    octx.rotate((crop.rotation * Math.PI) / 180);
    octx.scale(crop.flipX ? -1 : 1, crop.flipY ? -1 : 1);
    octx.drawImage(imgEl, -natW / 2, -natH / 2, natW, natH);

    // Draw the active crop box centered in the stage canvas
    const pad = 16;
    const availW = Math.max(40, cssW - pad * 2);
    const availH = Math.max(40, cssH - pad * 2);
    const aspect = matrixWidth / Math.max(1, matrixHeight);
    let boxW = availW;
    let boxH = boxW / aspect;
    if (boxH > availH) {
      boxH = availH;
      boxW = boxH * aspect;
    }
    const bx = (cssW - boxW) / 2;
    const by = (cssH - boxH) / 2;

    // Draw ghosted full image context behind crop frame
    const scaleX = boxW / sw;
    const scaleY = boxH / sh;
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.drawImage(
      orient,
      0,
      0,
      rotW,
      rotH,
      bx - sx * scaleX,
      by - sy * scaleY,
      rotW * scaleX,
      rotH * scaleY
    );
    ctx.restore();

    // Clip and render sharp active crop area
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, boxW, boxH);
    ctx.clip();
    ctx.fillStyle = '#000000';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.drawImage(orient, sx, sy, sw, sh, bx, by, boxW, boxH);

    // Rule-of-thirds grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(bx + (boxW * i) / 3, by);
      ctx.lineTo(bx + (boxW * i) / 3, by + boxH);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(bx, by + (boxH * i) / 3);
      ctx.lineTo(bx + boxW, by + (boxH * i) / 3);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp crop border & corner ticks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

    // Live tiny pixel-matrix preview
    if (mini) {
      mini.width = matrixWidth;
      mini.height = matrixHeight;
      const mctx = mini.getContext('2d');
      if (mctx) {
        mctx.fillStyle = '#000000';
        mctx.fillRect(0, 0, matrixWidth, matrixHeight);
        mctx.imageSmoothingEnabled = true;
        mctx.imageSmoothingQuality = 'high';
        mctx.drawImage(orient, sx, sy, sw, sh, 0, 0, matrixWidth, matrixHeight);
      }
    }
  }, [open, imgEl, crop, matrixWidth, matrixHeight]);

  if (!open || !file) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseOx: crop.offsetX,
      baseOy: crop.offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const sensitivity = 1 / 120;
    setCrop((prev) => ({
      ...prev,
      offsetX: Math.max(-1, Math.min(1, drag.baseOx + dx * sensitivity)),
      offsetY: Math.max(-1, Math.min(1, drag.baseOy + dy * sensitivity)),
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setCrop((prev) => ({
      ...prev,
      zoom: Math.max(0.5, Math.min(5, Number((prev.zoom + delta).toFixed(2)))),
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Crop image for LED matrix"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-lg ipx-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <GlassCard variant="clear" padding="20px" radius="28px" intensity={8}>
          <div className="space-y-4 text-neutral-100">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Crop for {matrixWidth}×{matrixHeight}
                </h2>
                <p className="text-xs text-neutral-400">
                  Drag to reposition · Scroll or slide to zoom
                </p>
              </div>
              <GlassButton
                type="button"
                size="sm"
                variant="clear"
                aria-label="Close cropper"
                icon={<X className="h-4 w-4" />}
                onClick={onCancel}
              />
            </div>

            {error ? (
              <p className="rounded-2xl border border-red-400/25 bg-red-500/10 p-4 text-sm text-red-200">
                {error}
              </p>
            ) : (
              <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#09090b]">
                <canvas
                  ref={stageCanvasRef}
                  data-testid="crop-stage-canvas"
                  className="block h-[240px] sm:h-[270px] w-full cursor-grab active:cursor-grabbing touch-none"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onWheel={handleWheel}
                />
                {/* Live tiny LED output preview corner badge */}
                <div className="pointer-events-none absolute bottom-2.5 right-2.5 flex items-center gap-2 rounded-xl border border-white/20 bg-black/75 p-1.5 backdrop-blur-sm">
                  <canvas
                    ref={previewCanvasRef}
                    className="h-7 w-14 rounded-sm bg-black"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </div>
              </div>
            )}

            {/* Zoom slider */}
            <div className="flex items-center gap-3">
              <ZoomIn className="h-4 w-4 shrink-0 text-neutral-300" />
              <div className="flex-1 min-w-0">
                <GlassSlider
                  aria-label="Crop zoom"
                  min={0.5}
                  max={5}
                  step={0.05}
                  value={crop.zoom}
                  tint="#f4f4f5"
                  onChange={(z) => setCrop((prev) => ({ ...prev, zoom: z }))}
                />
              </div>
              <span className="w-11 text-right font-mono text-xs tabular-nums text-neutral-200">
                {crop.zoom.toFixed(1)}×
              </span>
            </div>

            {/* Transform buttons */}
            <div className="grid grid-cols-4 gap-2">
              <GlassButton
                type="button"
                size="sm"
                variant="glass"
                icon={<RotateCw className="h-3.5 w-3.5" />}
                onClick={() =>
                  setCrop((prev) => ({
                    ...prev,
                    rotation: ((prev.rotation + 90) % 360) as 0 | 90 | 180 | 270,
                  }))
                }
                style={{ width: '100%' }}
              >
                90°
              </GlassButton>
              <GlassButton
                type="button"
                size="sm"
                variant={crop.flipX ? 'tinted-filled' : 'glass'}
                tint="#f4f4f5"
                icon={<FlipHorizontal2 className="h-3.5 w-3.5" />}
                onClick={() => setCrop((prev) => ({ ...prev, flipX: !prev.flipX }))}
                style={{ width: '100%' }}
              >
                Flip X
              </GlassButton>
              <GlassButton
                type="button"
                size="sm"
                variant={crop.flipY ? 'tinted-filled' : 'glass'}
                tint="#f4f4f5"
                icon={<FlipVertical2 className="h-3.5 w-3.5" />}
                onClick={() => setCrop((prev) => ({ ...prev, flipY: !prev.flipY }))}
                style={{ width: '100%' }}
              >
                Flip Y
              </GlassButton>
              <GlassButton
                type="button"
                size="sm"
                variant="clear"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => setCrop(DEFAULT_CROP)}
                style={{ width: '100%' }}
              >
                Reset
              </GlassButton>
            </div>

            {/* Primary actions */}
            <div className="flex items-center gap-2.5 pt-1">
              <GlassButton
                type="button"
                size="md"
                variant="glass"
                onClick={onSkipFit}
              >
                Use Full Fit
              </GlassButton>
              <div className="flex-1 min-w-0">
                <GlassButton
                  type="button"
                  size="md"
                  variant="filled"
                  tint="#f4f4f5"
                  icon={<Check className="h-4 w-4" />}
                  onClick={() => onApply(crop)}
                  style={{ width: '100%' }}
                >
                  Apply Crop
                </GlassButton>
              </div>
            </div>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
