import { useRef } from 'react';
import {
  Eraser,
  Paintbrush,
  Palette,
  Pipette,
  Save,
  Send,
  Shuffle,
  Trash2,
  Upload,
} from 'lucide-react';
import { COLOR_SWATCHES, STARTER_SPRITES, type PixelSprite } from '../ipixel/presets';
import type { SavedDrawing } from '../ipixel/storage';

export type DrawTool = 'brush' | 'eraser' | 'eyedropper';

interface DrawTabProps {
  tool: DrawTool;
  onToolChange: (tool: DrawTool) => void;
  brushColor: string;
  onBrushColorChange: (hex: string) => void;
  liveSync: boolean;
  onLiveSyncChange: (enabled: boolean) => void;
  fitMode: 'crop' | 'fit';
  onFitModeChange: (mode: 'crop' | 'fit') => void;
  saveSlot: number;
  onSaveSlotChange: (slot: number) => void;
  hoverCoord: { x: number; y: number } | null;
  savedDrawings: SavedDrawing[];
  busy: boolean;
  onClear: () => void;
  onStampSprite: (sprite: PixelSprite) => void;
  onGenerateRandom: () => void;
  onUploadFile: (file: File) => void;
  onSendDrawing: () => void;
  onSaveDrawing: () => void;
  onLoadDrawing: (drawing: SavedDrawing) => void;
  onDeleteDrawing: (id: string) => void;
}

export function DrawTab({
  tool,
  onToolChange,
  brushColor,
  onBrushColorChange,
  liveSync,
  onLiveSyncChange,
  fitMode,
  onFitModeChange,
  saveSlot,
  onSaveSlotChange,
  hoverCoord,
  savedDrawings,
  busy,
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-neutral-300 truncate">
          Tap the matrix above to paint pixels.
        </p>
        <span className="font-mono text-xs tabular-nums text-neutral-400 whitespace-nowrap shrink-0">
          {hoverCoord ? `X:${hoverCoord.x} Y:${hoverCoord.y}` : 'X:— Y:—'}
        </span>
      </div>

      {/* Tool strip */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => onToolChange('brush')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-medium transition-colors ${
            tool === 'brush'
              ? 'bg-orange-500 text-neutral-950'
              : 'bg-[#1b2027] text-neutral-200 hover:bg-[#232933]'
          }`}
        >
          <Paintbrush className="h-4 w-4" />
          <span>Draw</span>
        </button>
        <button
          type="button"
          onClick={() => onToolChange('eraser')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-medium transition-colors ${
            tool === 'eraser'
              ? 'bg-orange-500 text-neutral-950'
              : 'bg-[#1b2027] text-neutral-200 hover:bg-[#232933]'
          }`}
        >
          <Eraser className="h-4 w-4" />
          <span>Erase</span>
        </button>
        <button
          type="button"
          onClick={() => onToolChange('eyedropper')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-medium transition-colors ${
            tool === 'eyedropper'
              ? 'bg-orange-500 text-neutral-950'
              : 'bg-[#1b2027] text-neutral-200 hover:bg-[#232933]'
          }`}
        >
          <Pipette className="h-4 w-4" />
          <span>Pick</span>
        </button>
        <button
          type="button"
          onClick={onClear}
          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1b2027] px-2 text-sm font-medium text-neutral-200 hover:bg-red-500/20 hover:text-red-300 transition-colors"
        >
          <Trash2 className="h-4 w-4" />
          <span>Clear</span>
        </button>
      </div>

      {/* Swatches */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-neutral-200">Brush color</span>
          <span className="font-mono text-xs uppercase text-neutral-400">{brushColor}</span>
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
              className={`h-9 w-9 rounded-full transition-transform active:scale-95 ${
                brushColor.toLowerCase() === swatch && tool === 'brush'
                  ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0d0f12]'
                  : 'ring-1 ring-white/15'
              }`}
              style={{ backgroundColor: swatch }}
            />
          ))}
          <label
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-[#1b2027] text-neutral-300 hover:text-white transition-colors"
            title="Custom color"
          >
            <Palette className="h-4 w-4" />
            <input
              type="color"
              aria-label="Custom brush color"
              value={brushColor}
              onChange={(e) => {
                onBrushColorChange(e.target.value);
                onToolChange('brush');
              }}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {/* Quick actions: Sprites, Random Art, Image/GIF Upload */}
      <div className="space-y-3 border-t border-white/8 pt-5">
        <span className="text-sm font-medium text-neutral-200 block">Stamps and media</span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STARTER_SPRITES.map((sprite) => (
            <button
              key={sprite.id}
              type="button"
              onClick={() => onStampSprite(sprite)}
              className="min-h-[44px] rounded-xl bg-[#1b2027] px-3 text-sm font-medium text-neutral-200 hover:bg-[#232933] transition-colors"
            >
              {sprite.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#14171c] px-4 text-sm font-medium text-neutral-100 hover:bg-[#1b2027] transition-colors whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            <span>Upload Image / GIF</span>
          </button>
          <button
            type="button"
            onClick={onGenerateRandom}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#14171c] px-4 text-sm font-medium text-neutral-100 hover:bg-[#1b2027] transition-colors whitespace-nowrap"
          >
            <Shuffle className="h-4 w-4" />
            <span>Random Art</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400">Import fit:</span>
            <div className="flex rounded-lg bg-[#14171c] p-0.5">
              <button
                type="button"
                onClick={() => onFitModeChange('crop')}
                className={`min-h-[32px] rounded-md px-3 text-xs font-medium transition-colors ${
                  fitMode === 'crop' ? 'bg-[#262c36] text-white' : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Crop
              </button>
              <button
                type="button"
                onClick={() => onFitModeChange('fit')}
                className={`min-h-[32px] rounded-md px-3 text-xs font-medium transition-colors ${
                  fitMode === 'fit' ? 'bg-[#262c36] text-white' : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Fit
              </button>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300 min-h-[36px]">
            <input
              type="checkbox"
              checked={liveSync}
              onChange={(e) => onLiveSyncChange(e.target.checked)}
              className="h-4 w-4 accent-orange-500"
            />
            <span>Live pixel sync (Fun mode)</span>
          </label>
        </div>
      </div>

      {/* Send & save */}
      <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onSendDrawing}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-neutral-950 transition-all hover:bg-orange-400 active:scale-[0.99] disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span>{busy ? 'Sending…' : 'Send Drawing'}</span>
        </button>
        <input
          type="number"
          aria-label="Save slot"
          title="ROM slot (0 = temporary)"
          min={0}
          max={255}
          value={saveSlot}
          onChange={(e) => onSaveSlotChange(Math.max(0, Math.min(255, Number(e.target.value) || 0)))}
          className="min-h-[48px] w-16 rounded-xl border border-white/10 bg-[#14171c] px-2 text-center font-mono text-sm tabular-nums text-neutral-100 focus:border-orange-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={onSaveDrawing}
          aria-label="Save drawing to library"
          title="Save locally"
          className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-white/10 bg-[#1b2027] text-neutral-200 hover:bg-[#232933] transition-colors"
        >
          <Save className="h-4 w-4" />
        </button>
      </div>

      {/* Local saved library */}
      {savedDrawings.length > 0 && (
        <div className="space-y-2.5 border-t border-white/8 pt-5">
          <span className="text-sm font-medium text-neutral-200 block">Saved locally</span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {savedDrawings.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#14171c] p-2"
              >
                <button
                  type="button"
                  onClick={() => onLoadDrawing(d)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <img
                    src={d.dataUrl}
                    alt={d.name}
                    className="h-8 w-12 shrink-0 rounded bg-black object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <span className="truncate text-xs text-neutral-200">{d.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${d.name}`}
                  onClick={() => onDeleteDrawing(d.id)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-500/15 hover:text-red-300"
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
