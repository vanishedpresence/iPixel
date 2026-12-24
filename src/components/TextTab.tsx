import { Send, Palette } from 'lucide-react';
import {
  GlassButton,
  GlassInput,
  GlassSlider,
  GlassSwitch,
} from '@zakisheriff/liquid-glass';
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

const TEXT_PRESETS = ['HELLO', 'OPEN', 'LIVE', 'BRB', 'ON AIR'];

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
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor="ipixel-text-input" className="text-sm font-medium text-zinc-100">
            Message
          </label>
          <span className="font-mono text-xs tabular-nums text-zinc-400">
            {text.length} / 500 chars
          </span>
        </div>
        <GlassInput
          id="ipixel-text-input"
          value={text}
          maxLength={500}
          onChange={(e) => onTextChange(e.target.value)}
          onClear={() => onTextChange('')}
          placeholder="Type a message or [#f4f4f5]color[/] tag"
          tint="#f4f4f5"
          intensity={5}
        />

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {TEXT_PRESETS.map((preset) => (
            <GlassButton
              key={preset}
              type="button"
              size="sm"
              variant="clear"
              onClick={() => onTextChange(preset)}
            >
              {preset}
            </GlassButton>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-zinc-400">
          <span>Inline color:</span>
          <GlassButton
            type="button"
            size="sm"
            variant="tinted"
            tint="#ff5a67"
            onClick={() => insertColorTag('#ef4444')}
          >
            + Red
          </GlassButton>
          <GlassButton
            type="button"
            size="sm"
            variant="tinted"
            tint="#30d158"
            onClick={() => insertColorTag('#22c55e')}
          >
            + Green
          </GlassButton>
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            onClick={() => insertColorTag('#ffffff')}
          >
            + White
          </GlassButton>
        </div>
      </div>

      <div className="space-y-2.5">
        <span className="text-sm font-medium text-zinc-100 block">Animation</span>
        <div className="grid grid-cols-2 min-[400px]:grid-cols-3 gap-2">
          {TEXT_ANIMATION_OPTIONS.map((opt) => {
            const disabled = Boolean(opt.only32x32 && !is32x32);
            const active = animation === opt.value;
            return (
              <GlassButton
                key={opt.value}
                type="button"
                size="sm"
                disabled={disabled}
                variant={active ? 'filled' : 'glass'}
                tint="#f4f4f5"
                onClick={() => onAnimationChange(opt.value)}
                style={{ width: '100%' }}
              >
                {opt.label}
              </GlassButton>
            );
          })}
        </div>
        {!is32x32 && (
          <p className="text-xs text-zinc-400">
            Scroll Up and Scroll Down are only supported on 32×32 boards.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-white/10 pt-5">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-100">Text color</span>
            <span className="font-mono text-xs uppercase text-zinc-400">{color}</span>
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
                className={`ipx-swatch h-8 w-8 rounded-full ${
                  color.toLowerCase() === swatch && rainbowMode === 0
                    ? 'ring-2 ring-white ring-offset-2 ring-offset-[#09090b] shadow-lg'
                    : 'ring-1 ring-white/20'
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
            <label
              className="ipx-swatch flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12]"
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
            <span className="text-sm font-medium text-zinc-100">Background</span>
            <GlassSwitch
              checked={Boolean(bgColor)}
              onChange={(on) => onBgColorChange(on ? '#18181b' : null)}
              tint="#30d158"
              aria-label="Enable background color"
            />
          </div>
          {bgColor ? (
            <div className="flex items-center gap-3">
              <input
                type="color"
                aria-label="Background color"
                value={bgColor}
                onChange={(e) => onBgColorChange(e.target.value)}
                className="glass-field h-9 w-14 cursor-pointer rounded-xl p-0.5"
              />
              <span className="font-mono text-xs uppercase text-zinc-300">{bgColor}</span>
            </div>
          ) : (
            <p className="text-sm text-zinc-400 pt-1">Off (pure black LEDs)</p>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-100">Animation speed</span>
            <span className="font-mono text-xs tabular-nums text-zinc-300">{speed}%</span>
          </div>
          <GlassSlider
            aria-label="Animation speed"
            min={0}
            max={100}
            step={1}
            value={speed}
            tint="#f4f4f5"
            onChange={onSpeedChange}
          />
        </div>

        <div className="space-y-1.5 min-w-0">
          <label htmlFor="rainbow-select" className="text-sm font-medium text-zinc-100 block">
            Color mode
          </label>
          <select
            id="rainbow-select"
            value={rainbowMode}
            onChange={(e) => onRainbowModeChange(Number(e.target.value))}
            className="glass-field min-h-[44px] w-full rounded-full pl-4 pr-8 text-sm"
          >
            {RAINBOW_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {/* On-Board Hardware ROM Saving */}
        <div className="space-y-3 rounded-2xl border border-white/14 bg-white/[0.025] p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-sm font-medium text-zinc-100">
                Save on Board Memory
              </span>
              <span className="block text-[11px] text-zinc-400">
                {saveSlot > 0
                  ? `Stores permanently inside LED board ROM slot #${saveSlot}`
                  : 'Play live only (turn on to store on the board itself)'}
              </span>
            </div>
            <GlassSwitch
              checked={saveSlot > 0}
              onChange={(on) => onSaveSlotChange(on ? Math.max(1, saveSlot || 1) : 0)}
              tint="#30d158"
              aria-label="Save text on board ROM memory"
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
                  id="text-slot-input"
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
      </div>

      <GlassButton
        type="submit"
        size="lg"
        variant="filled"
        tint="#f4f4f5"
        disabled={busy || !text.trim()}
        icon={<Send className="h-4 w-4" />}
        style={{ width: '100%' }}
      >
        {busy
          ? 'Sending…'
          : saveSlot > 0
            ? `Save & Send to Slot ${saveSlot}`
            : 'Send Text to Board'}
      </GlassButton>
    </form>
  );
}
