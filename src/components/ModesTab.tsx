import { useState } from 'react';
import { AudioLines, Eye, Trash2, AlertTriangle } from 'lucide-react';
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
    <div className="space-y-8">
      {/* Rhythm equalizer */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-neutral-100">Rhythm Equalizer</h3>
          <button
            type="button"
            onClick={randomizeLevels}
            className="text-xs font-medium text-orange-400 hover:text-orange-300 min-h-[32px]"
          >
            Shuffle levels
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {RHYTHM_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onRhythmStyleChange(st.id)}
              className={`min-h-[42px] rounded-xl px-1 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                rhythmStyle === st.id
                  ? 'bg-orange-500 text-neutral-950'
                  : 'bg-[#1b2027] text-neutral-200 hover:bg-[#232933]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-11 gap-1.5 rounded-2xl border border-white/8 bg-[#14171c] px-3 py-4">
          {rhythmLevels.map((lvl, idx) => (
            <div key={idx} className="flex flex-col items-center gap-2">
              <div className="relative flex h-24 w-full items-end justify-center overflow-hidden rounded-md bg-[#0d0f12]">
                <div
                  className="w-full rounded-t bg-orange-500/85 transition-all duration-100"
                  style={{ height: `${(lvl / 15) * 100}%` }}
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
              <span className="font-mono text-[10px] tabular-nums text-neutral-400">{lvl}</span>
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={onSendRhythm}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-neutral-950 transition-all hover:bg-orange-400 active:scale-[0.99] disabled:opacity-50"
        >
          <AudioLines className="h-4 w-4" />
          <span>Send Equalizer Frame</span>
        </button>

        {/* Compact Rhythm Alt mode */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#14171c] p-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-neutral-300">Alt mode:</span>
            <select
              aria-label="Alternative rhythm style"
              value={altStyle}
              onChange={(e) => setAltStyle(Number(e.target.value))}
              className="min-h-[36px] rounded-lg border border-white/10 bg-[#1b2027] px-2.5 text-xs text-neutral-100"
            >
              <option value={0}>Style 0</option>
              <option value={1}>Style 1</option>
            </select>
            <label className="flex items-center gap-2 text-xs text-neutral-400">
              <span>T</span>
              <input
                type="number"
                min={0}
                max={7}
                value={altSpeed}
                onChange={(e) => setAltSpeed(Math.max(0, Math.min(7, Number(e.target.value) || 0)))}
                className="min-h-[36px] w-12 rounded-lg border border-white/10 bg-[#1b2027] px-2 text-center font-mono text-xs text-neutral-100"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onSendRhythm2(altStyle, altSpeed)}
            className="min-h-[36px] rounded-lg bg-[#232933] px-3.5 text-xs font-medium text-neutral-100 hover:bg-[#2d3542]"
          >
            Trigger Alt
          </button>
        </div>
      </section>

      {/* Fun Mode & Slots */}
      <section className="space-y-4 border-t border-white/8 pt-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-neutral-100">Direct Pixel Mode</h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Enables real-time single-pixel updates on the matrix (Fun Mode).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onFunModeToggle(!funMode)}
            className={`min-h-[40px] rounded-xl px-4 text-sm font-medium transition-colors whitespace-nowrap ${
              funMode
                ? 'bg-orange-500 text-neutral-950'
                : 'bg-[#1b2027] text-neutral-200 hover:bg-[#232933]'
            }`}
          >
            {funMode ? 'Enabled' : 'Disabled'}
          </button>
        </div>
      </section>

      <section className="space-y-4 border-t border-white/8 pt-6">
        <h3 className="font-display text-base font-semibold text-neutral-100">Memory Slots</h3>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-neutral-300 mr-1">
            <span>Slot</span>
            <input
              type="number"
              min={0}
              max={255}
              value={slotInput}
              onChange={(e) => onSlotInputChange(Math.max(0, Math.min(255, Number(e.target.value) || 0)))}
              className="min-h-[44px] w-20 rounded-xl border border-white/10 bg-[#14171c] px-3 font-mono text-sm tabular-nums text-neutral-100"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => onShowSlot(slotInput)}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1b2027] px-4 text-sm font-medium text-neutral-100 hover:bg-[#232933]"
          >
            <Eye className="h-4 w-4" />
            <span>Show Slot</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDeleteSlot(slotInput)}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1b2027] px-4 text-sm font-medium text-red-300 hover:bg-red-500/15"
          >
            <Trash2 className="h-4 w-4" />
            <span>Delete</span>
          </button>
        </div>

        <div className="pt-2">
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/5 px-4 text-sm font-medium text-red-300 hover:bg-red-500/15 transition-colors"
            >
              <AlertTriangle className="h-4 w-4" />
              <span>Clear Device ROM</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3">
              <span className="text-xs text-red-200">
                Erase all saved slots and settings on the board?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[36px] rounded-lg bg-[#1b2027] px-3 text-xs font-medium text-neutral-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearRom();
                    setConfirmClear(false);
                  }}
                  className="min-h-[36px] rounded-lg bg-red-500 px-3 text-xs font-semibold text-white hover:bg-red-400"
                >
                  Confirm Clear
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
