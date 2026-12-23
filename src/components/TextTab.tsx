import { Send, Palette } from 'lucide-react';
import {
  RAINBOW_MODES,
  TEXT_ANIMATION_OPTIONS,
  TextAnimation,
} from '../ipixel/constants';
import { COLOR_SWATCHES } from '../ipixel/presets';

interface TextTabProps {
  text: string;
  onTextChange: (val: string) => void;
  color: string;
  onColorChange: (val: string) => void;
  bgColor: string | null;
  onBgColorChange: (val: string | null) => void;
  animation: TextAnimation;
  onAnimationChange: (val: TextAnimation) => void;
  speed: number;
  onSpeedChange: (val: number) => void;
  rainbowMode: number;
  onRainbowModeChange: (val: number) => void;
  saveSlot: number;
  onSaveSlotChange: (val: number) => void;
  matrixWidth: number;
  matrixHeight: number;
  busy: boolean;
  onSend: () => void;
}

export function TextTab({
  text,
  onTextChange,
  color,
  onColorChange,
  bgColor,
  onBgColorChange,
  animation,
  onAnimationChange,
  speed,
  onSpeedChange,
  rainbowMode,
  onRainbowModeChange,
  saveSlot,
  onSaveSlotChange,
  matrixWidth,
  matrixHeight,
  busy,
  onSend,
}: TextTabProps) {
  const is32x32 = matrixWidth === 32 && matrixHeight === 32;

  const insertColorTag = (hex: string) => {
    const clean = hex.replace('#', '');
    onTextChange(`${text}[#${clean}]WORD[/]`);
  };

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
    >
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor="ipixel-text-input" className="text-sm font-medium text-neutral-200">
            Message
          </label>
          <span className="font-mono text-xs tabular-nums text-neutral-400">
            {text.length} / 500 chars
          </span>
        </div>
        <textarea
          id="ipixel-text-input"
          rows={2}
          maxLength={500}
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder="Type a message or use [#ff0000]color[/] tags"
          className="w-full rounded-xl border border-white/10 bg-[#14171c] px-4 py-3 text-base text-neutral-100 placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40"
        />
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-neutral-400">
          <span>Inline tag:</span>
          <button
            type="button"
            onClick={() => insertColorTag('#ef4444')}
            className="min-h-[32px] rounded-md px-2 font-mono text-red-400 hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            + Red
          </button>
          <button
            type="button"
            onClick={() => insertColorTag('#22c55e')}
            className="min-h-[32px] rounded-md px-2 font-mono text-emerald-400 hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            + Green
          </button>
          <button
            type="button"
            onClick={() => insertColorTag('#38bdf8')}
            className="min-h-[32px] rounded-md px-2 font-mono text-sky-400 hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            + Cyan
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        <span className="text-sm font-medium text-neutral-200 block">Animation</span>
        <div className="grid grid-cols-3 gap-2">
          {TEXT_ANIMATION_OPTIONS.map((opt) => {
            const disabled = Boolean(opt.only32x32 && !is32x32);
            const active = animation === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={disabled}
                onClick={() => onAnimationChange(opt.value)}
                className={`min-h-[44px] rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-orange-500 text-neutral-950'
                    : disabled
                      ? 'bg-[#14171c] text-neutral-600 cursor-not-allowed'
                      : 'bg-[#1b2027] text-neutral-200 hover:bg-[#232933]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {!is32x32 && (
          <p className="text-xs text-neutral-500">
            Scroll Up and Scroll Down are only supported on 32×32 boards.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-neutral-200">Text color</span>
            <span className="font-mono text-xs uppercase text-neutral-400">{color}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {COLOR_SWATCHES.filter((c) => c !== '#000000').map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Select text color ${swatch}`}
                onClick={() => {
                  onColorChange(swatch);
                  onRainbowModeChange(0);
                }}
                className={`h-8 w-8 rounded-full transition-transform active:scale-95 ${
                  color.toLowerCase() === swatch && rainbowMode === 0
                    ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0d0f12]'
                    : 'ring-1 ring-white/15'
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
            <label
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-[#1b2027] text-neutral-300 hover:text-white"
              title="Custom color"
            >
              <Palette className="h-4 w-4" />
              <input
                type="color"
                aria-label="Custom text color"
                value={color}
                onChange={(e) => {
                  onColorChange(e.target.value);
                  onRainbowModeChange(0);
                }}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-neutral-200">Background</span>
            <button
              type="button"
              onClick={() => onBgColorChange(bgColor ? null : '#111827')}
              className="text-xs font-medium text-orange-400 hover:text-orange-300 min-h-[28px]"
            >
              {bgColor ? 'Clear' : 'Enable'}
            </button>
          </div>
          {bgColor ? (
            <div className="flex items-center gap-3">
              <input
                type="color"
                aria-label="Background color"
                value={bgColor}
                onChange={(e) => onBgColorChange(e.target.value)}
                className="h-9 w-14 cursor-pointer rounded-lg border border-white/10 bg-[#14171c] p-0.5"
              />
              <span className="font-mono text-xs uppercase text-neutral-400">{bgColor}</span>
            </div>
          ) : (
            <p className="text-sm text-neutral-500 pt-1">Off (pure black LEDs)</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="text-speed-range" className="text-sm font-medium text-neutral-200">
              Animation speed
            </label>
            <span className="font-mono text-xs tabular-nums text-neutral-300">{speed}%</span>
          </div>
          <input
            id="text-speed-range"
            type="range"
            min={0}
            max={100}
            value={speed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            className="hw-slider"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="rainbow-select" className="text-sm font-medium text-neutral-200 block">
              Color mode
            </label>
            <select
              id="rainbow-select"
              value={rainbowMode}
              onChange={(e) => onRainbowModeChange(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#14171c] px-3 text-sm text-neutral-100 focus:border-orange-500 focus:outline-none"
            >
              {RAINBOW_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="text-slot-input" className="text-sm font-medium text-neutral-200 block">
              Save slot
            </label>
            <input
              id="text-slot-input"
              type="number"
              min={0}
              max={255}
              value={saveSlot}
              onChange={(e) => onSaveSlotChange(Math.max(0, Math.min(255, Number(e.target.value) || 0)))}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#14171c] px-3 font-mono text-sm tabular-nums text-neutral-100 focus:border-orange-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={busy || !text.trim()}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-6 py-3 text-sm font-semibold text-neutral-950 transition-all hover:bg-orange-400 active:scale-[0.99] disabled:opacity-50"
      >
        <Send className="h-4 w-4" />
        <span>{busy ? 'Sending…' : 'Send Text to Board'}</span>
      </button>
    </form>
  );
}
