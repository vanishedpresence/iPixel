import { useState } from 'react';
import { AudioLines, Eye, Trash2, AlertTriangle } from 'lucide-react';
import {
  GlassAlert,
  GlassButton,
  GlassSwitch,
} from '@zakisheriff/liquid-glass';
import { RHYTHM_STYLES } from '../ipixel/constants';

interface ModesTabProps {
  rhythmStyle: number;
  onRhythmStyleChange: (style: number) => void;
  rhythmLevels: number[];
  onRhythmLevelsChange: (levels: number[]) => void;
  funMode: boolean;
  onFunModeToggle: (enable: boolean) => void;
  slotInput: number;
  onSlotInputChange: (slot: number) => void;
  busy: boolean;
  onSendRhythm: () => void;
  onSendRhythm2: (style: number, speed: number) => void;
  onShowSlot: (slot: number) => void;
  onDeleteSlot: (slot: number) => void;
  onClearRom: () => void;
}

export function ModesTab({
  rhythmStyle,
  onRhythmStyleChange,
  rhythmLevels,
  onRhythmLevelsChange,
  funMode,
  onFunModeToggle,
  slotInput,
  onSlotInputChange,
  busy,
  onSendRhythm,
  onSendRhythm2,
  onShowSlot,
  onDeleteSlot,
  onClearRom,
}: ModesTabProps) {
  const [altStyle, setAltStyle] = useState(0);
  const [altSpeed, setAltSpeed] = useState(4);
  const [confirmClear, setConfirmClear] = useState(false);

  const randomizeLevels = () => {
    const next = Array.from({ length: 11 }, () => Math.floor(Math.random() * 14) + 2);
    onRhythmLevelsChange(next);
  };

  return (
    <div className="space-y-7">
      {/* Rhythm equalizer */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-zinc-100">Rhythm Equalizer</h3>
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            onClick={randomizeLevels}
          >
            Shuffle levels
          </GlassButton>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
          {RHYTHM_STYLES.map((st) => (
            <GlassButton
              key={st.id}
              type="button"
              size="sm"
              variant={rhythmStyle === st.id ? 'filled' : 'glass'}
              tint="#f4f4f5"
              onClick={() => onRhythmStyleChange(st.id)}
              style={{ width: '100%' }}
            >
              {st.label}
            </GlassButton>
          ))}
        </div>

        <div className="grid grid-cols-11 gap-1.5 rounded-3xl border border-white/12 bg-white/[0.03] px-3 py-4">
          {rhythmLevels.map((lvl, idx) => (
            <div key={idx} className="flex flex-col items-center gap-2">
              <div className="relative flex h-24 w-full items-end justify-center overflow-hidden rounded-lg bg-white/[0.06]">
                <div
                  className="w-full rounded-t-md rounded-b-sm bg-gradient-to-t from-zinc-500 via-zinc-200 to-white transition-all duration-150 ease-out"
                  style={{ height: `${Math.max(8, (lvl / 15) * 100)}%` }}
                />
                <input
                  type="range"
                  aria-label={`Band ${idx + 1} level`}
                  min={0}
                  max={15}
                  value={lvl}
                  onChange={(e) => {
                    const copy = [...rhythmLevels];
                    copy[idx] = Number(e.target.value);
                    onRhythmLevelsChange(copy);
                  }}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                />
              </div>
              <span className="font-mono text-[10px] tabular-nums text-zinc-300">{lvl}</span>
            </div>
          ))}
        </div>

        <GlassButton
          type="button"
          size="lg"
          variant="filled"
          tint="#f4f4f5"
          disabled={busy}
          icon={<AudioLines className="h-4 w-4" />}
          onClick={onSendRhythm}
          style={{ width: '100%' }}
        >
          Send Equalizer Frame
        </GlassButton>

        {/* Compact Rhythm Alt mode */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.03] p-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-zinc-300">Alt mode</span>
            <select
              aria-label="Alternative rhythm style"
              value={altStyle}
              onChange={(e) => setAltStyle(Number(e.target.value))}
              className="glass-field min-h-[36px] rounded-full px-3 text-xs"
            >
              <option value={0}>Style 0</option>
              <option value={1}>Style 1</option>
            </select>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <span>Speed</span>
              <input
                type="number"
                min={0}
                max={7}
                value={altSpeed}
                onChange={(e) => setAltSpeed(Math.max(0, Math.min(7, Number(e.target.value) || 0)))}
                className="glass-field min-h-[36px] w-14 rounded-full px-2 text-center font-mono text-xs"
              />
            </label>
          </div>
          <GlassButton
            type="button"
            size="sm"
            variant="glass"
            disabled={busy}
            onClick={() => onSendRhythm2(altStyle, altSpeed)}
          >
            Trigger Alt
          </GlassButton>
        </div>
      </section>

      {/* Direct Pixel Mode switch */}
      <section className="border-t border-white/10 pt-6">
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-zinc-100">Direct Pixel Mode</h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Enables real-time single-pixel updates on the matrix (Fun Mode).
            </p>
          </div>
          <GlassSwitch
            checked={funMode}
            onChange={onFunModeToggle}
            tint="#30d158"
            aria-label="Enable direct pixel mode"
          />
        </label>
      </section>

      {/* Memory slots */}
      <section className="space-y-4 border-t border-white/10 pt-6">
        <div>
          <h3 className="font-display text-base font-semibold text-zinc-100">
            On-Board Memory (ROM)
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
            Recall or manage text, images, and GIFs stored permanently inside your LED board.
            Clock, scoreboard, and equalizer modes run live only.
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 3, 4].map((slot) => (
            <GlassButton
              key={slot}
              type="button"
              size="sm"
              variant={slotInput === slot ? 'filled' : 'glass'}
              tint="#f4f4f5"
              disabled={busy}
              onClick={() => {
                onSlotInputChange(slot);
                onShowSlot(slot);
              }}
              style={{ width: '100%' }}
            >
              Slot {slot}
            </GlassButton>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            <span>Slot #</span>
            <input
              type="number"
              min={1}
              max={255}
              value={slotInput}
              onChange={(e) => onSlotInputChange(Math.max(1, Math.min(255, Number(e.target.value) || 1)))}
              className="glass-field min-h-[42px] w-16 rounded-full px-2.5 text-center font-mono text-sm tabular-nums"
            />
          </label>
          <div className="flex-1 min-w-[110px]">
            <GlassButton
              type="button"
              size="md"
              variant="glass"
              disabled={busy}
              icon={<Eye className="h-4 w-4" />}
              onClick={() => onShowSlot(slotInput)}
              style={{ width: '100%' }}
            >
              Show
            </GlassButton>
          </div>
          <GlassButton
            type="button"
            size="md"
            destructive
            disabled={busy}
            icon={<Trash2 className="h-4 w-4" />}
            onClick={() => onDeleteSlot(slotInput)}
          >
            Delete
          </GlassButton>
        </div>

        <GlassButton
          type="button"
          size="md"
          variant="tinted-filled"
          destructive
          icon={<AlertTriangle className="h-4 w-4" />}
          onClick={() => setConfirmClear(true)}
          style={{ width: '100%' }}
        >
          Clear Device ROM
        </GlassButton>

        <GlassAlert
          open={confirmClear}
          onClose={() => setConfirmClear(false)}
          title="Clear Device ROM?"
          message="This erases every saved image, animation, and custom slot stored on the LED board. It cannot be undone."
          actions={[
            { label: 'Cancel', role: 'cancel' },
            { label: 'Clear ROM', role: 'destructive', onSelect: onClearRom },
          ]}
        />
      </section>
    </div>
  );
}
