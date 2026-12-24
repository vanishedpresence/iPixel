import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Contrast,
  Crop,
  Download,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  PaintBucket,
  Paintbrush,
  Palette,
  Pipette,
  Redo2,
  Save,
  Send,
  Shuffle,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  GlassButton,
  GlassSegmented,
  GlassSlider,
  GlassSwitch,
} from '@zakisheriff/liquid-glass';
import type { FitMode, ScaleQuality } from '../ipixel/bitmapFont';
import { COLOR_SWATCHES, STARTER_SPRITES, type PixelSprite } from '../ipixel/presets';
import type { SavedDrawing } from '../ipixel/storage';

export type DrawTool = 'brush' | 'eraser' | 'bucket' | 'eyedropper';
export type SendMethod = 'image' | 'pixels';

interface DrawTabProps {
  tool: DrawTool;
  onToolChange: (tool: DrawTool) => void;
  brushColor: string;
  onBrushColorChange: (hex: string) => void;
  liveSync: boolean;
  onLiveSyncChange: (enabled: boolean) => void;
  fitMode: FitMode;
  onFitModeChange: (mode: FitMode) => void;
  scaleQuality: ScaleQuality;
  onScaleQualityChange: (q: ScaleQuality) => void;
  sendMethod: SendMethod;
  onSendMethodChange: (method: SendMethod) => void;
  imgBrightness: number;
  onImgBrightnessChange: (val: number) => void;
  imgContrast: number;
  onImgContrastChange: (val: number) => void;
  hasUploadedSource: boolean;
  isAnimatedGif: boolean;
  imageReport: string | null;
  saveSlot: number;
  onSaveSlotChange: (slot: number) => void;
  hoverCoord: { x: number; y: number } | null;
  savedDrawings: SavedDrawing[];
  canUndo: boolean;
  canRedo: boolean;
  busy: boolean;
  sendProgress: string | null;
  onUndo: () => void;
  onRedo: () => void;
  onFlipX: () => void;
  onFlipY: () => void;
  onShift: (dx: number, dy: number) => void;
  onInvert: () => void;
  onRecrop: () => void;
  onExportPng: () => void;
  onClear: () => void;
  onStampSprite: (sprite: PixelSprite) => void;
  onGenerateRandom: () => void;
  onUploadFile: (file: File) => void;
  onSendDrawing: () => void;
  onSaveDrawing: () => void;
  onLoadDrawing: (drawing: SavedDrawing) => void;
  onDeleteDrawing: (id: string) => void;
}

const TOOL_OPTIONS: DrawTool[] = ['brush', 'eraser', 'bucket', 'eyedropper'];
const FIT_OPTIONS: FitMode[] = ['crop', 'fit', 'stretch'];
const SCALE_OPTIONS: ScaleQuality[] = ['smooth', 'crisp'];
const METHOD_OPTIONS: SendMethod[] = ['image', 'pixels'];

export function DrawTab({
  tool,
  onToolChange,
  brushColor,
  onBrushColorChange,
  liveSync,
  onLiveSyncChange,
  fitMode,
  onFitModeChange,
  scaleQuality,
  onScaleQualityChange,
  sendMethod,
  onSendMethodChange,
  imgBrightness,
  onImgBrightnessChange,
  imgContrast,
  onImgContrastChange,
  hasUploadedSource,
  isAnimatedGif,
  imageReport,
  saveSlot,
  onSaveSlotChange,
  hoverCoord,
  savedDrawings,
  canUndo,
  canRedo,
  busy,
  sendProgress,
  onUndo,
  onRedo,
  onFlipX,
  onFlipY,
  onShift,
  onInvert,
  onRecrop,
  onExportPng,
  onClear,
  onStampSprite,
  onGenerateRandom,
  onUploadFile,
  onSendDrawing,
  onSaveDrawing,
  onLoadDrawing,
  onDeleteDrawing,
}: DrawTabProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUploadFile(file);
  };

  const toolIndex = Math.max(0, TOOL_OPTIONS.indexOf(tool));
  const fitIndex = Math.max(0, FIT_OPTIONS.indexOf(fitMode));
  const scaleIndex = Math.max(0, SCALE_OPTIONS.indexOf(scaleQuality));
  const methodIndex = Math.max(0, METHOD_OPTIONS.indexOf(sendMethod));

  return (
    <div
      className="space-y-5"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs sm:text-sm text-zinc-400">
          Tap matrix to paint.
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-xs tabular-nums text-zinc-400 whitespace-nowrap">
            {hoverCoord ? `X:${hoverCoord.x} Y:${hoverCoord.y}` : 'X:— Y:—'}
          </span>
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            icon={<Undo2 className="h-3.5 w-3.5" />}
          />
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="Redo"
            title="Redo (Ctrl+Y)"
            icon={<Redo2 className="h-3.5 w-3.5" />}
          />
        </div>
      </div>

      {/* Tool segmented control + Clear button */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[230px]">
          <GlassSegmented
            aria-label="Drawing tool"
            className="ipx-seg-full"
            size="sm"
            options={[
              { label: 'Draw', icon: <Paintbrush className="h-3.5 w-3.5" /> },
              { label: 'Erase', icon: <Eraser className="h-3.5 w-3.5" /> },
              { label: 'Fill', icon: <PaintBucket className="h-3.5 w-3.5" /> },
              { label: 'Pick', icon: <Pipette className="h-3.5 w-3.5" /> },
            ]}
            value={toolIndex}
            onChange={(idx) => onToolChange(TOOL_OPTIONS[idx])}
          />
        </div>
        <GlassButton
          type="button"
          size="sm"
          destructive
          icon={<Trash2 className="h-3.5 w-3.5" />}
          onClick={onClear}
          aria-label="Clear canvas"
        >
          Clear
        </GlassButton>
      </div>

      {/* Compact transform & nudge bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <GlassButton
          type="button"
          size="sm"
          variant="clear"
          icon={<FlipHorizontal2 className="h-3.5 w-3.5" />}
          onClick={onFlipX}
          aria-label="Flip horizontally"
        >
          Flip H
        </GlassButton>
        <GlassButton
          type="button"
          size="sm"
          variant="clear"
          icon={<FlipVertical2 className="h-3.5 w-3.5" />}
          onClick={onFlipY}
          aria-label="Flip vertically"
        >
          Flip V
        </GlassButton>
        <GlassButton
          type="button"
          size="sm"
          variant="clear"
          icon={<Contrast className="h-3.5 w-3.5" />}
          onClick={onInvert}
          aria-label="Invert colors"
        >
          Invert
        </GlassButton>
        <div className="ml-auto flex items-center gap-1">
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            aria-label="Shift left"
            onClick={() => onShift(-1, 0)}
            icon={<ArrowLeft className="h-3.5 w-3.5" />}
          />
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            aria-label="Shift up"
            onClick={() => onShift(0, -1)}
            icon={<ArrowUp className="h-3.5 w-3.5" />}
          />
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            aria-label="Shift down"
            onClick={() => onShift(0, 1)}
            icon={<ArrowDown className="h-3.5 w-3.5" />}
          />
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            aria-label="Shift right"
            onClick={() => onShift(1, 0)}
            icon={<ArrowRight className="h-3.5 w-3.5" />}
          />
        </div>
      </div>

      {/* Brush swatches */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-zinc-100">Brush color</span>
          <span className="font-mono text-xs uppercase text-zinc-400">{brushColor}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {COLOR_SWATCHES.filter((c) => c !== '#000000').map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={`Select brush color ${swatch}`}
              onClick={() => {
                onBrushColorChange(swatch);
                if (tool === 'eraser') onToolChange('brush');
              }}
              className={`ipx-swatch h-9 w-9 rounded-full ${
                brushColor.toLowerCase() === swatch && (tool === 'brush' || tool === 'bucket')
                  ? 'ring-2 ring-white ring-offset-2 ring-offset-[#09090b] shadow-lg'
                  : 'ring-1 ring-white/20'
              }`}
              style={{ backgroundColor: swatch }}
            />
          ))}
          <label
            className="ipx-swatch flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12]"
            title="Custom color"
          >
            <Palette className="h-4 w-4" />
            <input
              type="color"
              aria-label="Custom brush color"
              value={brushColor}
              onChange={(e) => {
                onBrushColorChange(e.target.value);
                if (tool === 'eraser') onToolChange('brush');
              }}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {/* Universal Image Upload + Cropper */}
      <div className="space-y-3.5 border-t border-white/10 pt-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-zinc-100">Upload any image or GIF</span>
          <span className="text-xs text-zinc-400">Crop &amp; auto-normalize</span>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadFile(f);
            e.target.value = '';
          }}
        />

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-[165px]">
            <GlassButton
              type="button"
              size="md"
              variant={dragging ? 'filled' : 'glass'}
              tint="#f4f4f5"
              icon={<Upload className="h-4 w-4" />}
              onClick={() => fileRef.current?.click()}
              style={{ width: '100%' }}
            >
              {dragging ? 'Drop image here' : 'Upload Image / GIF'}
            </GlassButton>
          </div>
          {hasUploadedSource && !isAnimatedGif && (
            <GlassButton
              type="button"
              size="md"
              variant="clear"
              icon={<Crop className="h-4 w-4" />}
              onClick={onRecrop}
            >
              Re-crop
            </GlassButton>
          )}
          <GlassButton
            type="button"
            size="md"
            variant="clear"
            icon={<Shuffle className="h-4 w-4" />}
            onClick={onGenerateRandom}
          >
            Random
          </GlassButton>
        </div>

        {imageReport && (
          <p className="rounded-2xl border border-white/15 bg-white/[0.04] px-3.5 py-2 font-mono text-[11px] leading-relaxed text-zinc-200">
            {imageReport}
          </p>
        )}

        {/* Fit / Scaling */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-medium text-zinc-300">Fit</span>
            <GlassSegmented
              aria-label="Image fit mode"
              size="sm"
              options={['Crop', 'Fit', 'Stretch']}
              value={fitIndex}
              onChange={(idx) => onFitModeChange(FIT_OPTIONS[idx])}
            />
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-xs font-medium text-zinc-300">Scale</span>
            <GlassSegmented
              aria-label="Image scale quality"
              size="sm"
              options={['Smooth', 'Crisp']}
              value={scaleIndex}
              onChange={(idx) => onScaleQualityChange(SCALE_OPTIONS[idx])}
            />
          </div>
        </div>

        {hasUploadedSource && (
          <div className="grid grid-cols-2 gap-5 pt-1">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-300">
                <span>Exposure</span>
                <span className="font-mono tabular-nums">
                  {imgBrightness > 0 ? `+${imgBrightness}` : imgBrightness}
                </span>
              </div>
              <GlassSlider
                aria-label="Image exposure"
                min={-60}
                max={60}
                step={1}
                value={imgBrightness}
                tint="#f4f4f5"
                onChange={onImgBrightnessChange}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-300">
                <span>Contrast</span>
                <span className="font-mono tabular-nums">
                  {imgContrast > 0 ? `+${imgContrast}` : imgContrast}
                </span>
              </div>
              <GlassSlider
                aria-label="Image contrast"
                min={-50}
                max={80}
                step={1}
                value={imgContrast}
                tint="#f4f4f5"
                onChange={onImgContrastChange}
              />
            </div>
          </div>
        )}

        {/* Quick starter stamps */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {STARTER_SPRITES.map((sprite) => (
            <GlassButton
              key={sprite.id}
              type="button"
              size="sm"
              variant="clear"
              onClick={() => onStampSprite(sprite)}
              style={{ width: '100%' }}
            >
              {sprite.label}
            </GlassButton>
          ))}
        </div>

        {/* Send mode + Live paint switch */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-zinc-300 shrink-0">Method</span>
            <GlassSegmented
              aria-label="Image transfer method"
              size="sm"
              options={['PNG / GIF', 'Pixels']}
              value={methodIndex}
              onChange={(idx) => onSendMethodChange(METHOD_OPTIONS[idx])}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-zinc-200 min-h-[36px]">
            <span>Live paint</span>
            <GlassSwitch
              checked={liveSync}
              onChange={onLiveSyncChange}
              tint="#30d158"
              aria-label="Toggle live paint mode"
            />
          </label>
        </div>
      </div>

      {/* On-Board Hardware ROM Saving */}
      {sendMethod === 'image' && (
        <div className="space-y-3 rounded-2xl border border-white/14 bg-white/[0.025] p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-sm font-medium text-zinc-100">
                Save on Board Memory
              </span>
              <span className="block text-[11px] text-zinc-400">
                {saveSlot > 0
                  ? `Stores permanently inside LED board ROM slot #${saveSlot}`
                  : 'Play live only (turn on to store inside the board itself)'}
              </span>
            </div>
            <GlassSwitch
              checked={saveSlot > 0}
              onChange={(on) => onSaveSlotChange(on ? Math.max(1, saveSlot || 1) : 0)}
              tint="#30d158"
              aria-label="Save image on board ROM memory"
            />
          </div>

          {saveSlot > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {[1, 2, 3, 4].map((slot) => (
                <GlassButton
                  key={slot}
                  type="button"
                  size="sm"
                  variant={saveSlot === slot ? 'filled' : 'glass'}
                  tint="#f4f4f5"
                  onClick={() => onSaveSlotChange(slot)}
                >
                  Slot {slot}
                </GlassButton>
              ))}
              <label className="ml-auto flex items-center gap-1.5 text-xs text-zinc-300">
                <span>#</span>
                <input
                  type="number"
                  aria-label="Board ROM slot number"
                  min={1}
                  max={255}
                  value={saveSlot}
                  onChange={(e) =>
                    onSaveSlotChange(Math.max(1, Math.min(255, Number(e.target.value) || 1)))
                  }
                  className="glass-field h-9 w-16 rounded-full px-2 text-center font-mono text-xs tabular-nums"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* Send, Save locally & Export */}
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <GlassButton
            type="button"
            size="lg"
            variant="filled"
            tint="#f4f4f5"
            disabled={busy}
            icon={<Send className="h-4 w-4" />}
            onClick={onSendDrawing}
            style={{ width: '100%' }}
          >
            {sendProgress ??
              (busy
                ? 'Sending…'
                : sendMethod === 'pixels'
                  ? 'Force Paint'
                  : saveSlot > 0
                    ? `Save to Slot ${saveSlot}`
                    : 'Send to Board')}
          </GlassButton>
        </div>
        <GlassButton
          type="button"
          size="lg"
          variant="glass"
          icon={<Save className="h-4 w-4" />}
          onClick={onSaveDrawing}
          aria-label="Save drawing to app library"
          title="Save to app library"
        />
        <GlassButton
          type="button"
          size="lg"
          variant="clear"
          icon={<Download className="h-4 w-4" />}
          onClick={onExportPng}
          aria-label="Download 24-bit RGB PNG"
          title="Export PNG"
        />
      </div>

      {/* Local saved library */}
      {savedDrawings.length > 0 && (
        <div className="space-y-2.5 border-t border-white/10 pt-5">
          <span className="text-sm font-medium text-zinc-100 block">Saved locally</span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {savedDrawings.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-white/12 bg-white/[0.03] p-2 transition-colors hover:bg-white/[0.07]"
              >
                <button
                  type="button"
                  onClick={() => onLoadDrawing(d)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <img
                    src={d.dataUrl}
                    alt={d.name}
                    className="h-8 w-12 shrink-0 rounded-lg bg-black object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <span className="truncate text-xs text-zinc-100">{d.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${d.name}`}
                  onClick={() => onDeleteDrawing(d.id)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-red-500/20 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
