import { Clock, Minus, Pause, Play, Plus, RefreshCw, Square } from 'lucide-react';
import { CLOCK_STYLES, TimerAction } from '../ipixel/constants';

interface ClockTabProps {
  clockStyle: number;
  onClockStyleChange: (style: number) => void;
  showDate: boolean;
  onShowDateChange: (show: boolean) => void;
  format24: boolean;
  onFormat24Change: (f24: boolean) => void;
  scoreP1: number;
  scoreP2: number;
  onScoreChange: (p1: number, p2: number) => void;
  busy: boolean;
  onApplyClock: () => void;
  onSyncTime: () => void;
  onTimerAction: (action: TimerAction) => void;
  onApplyScores: () => void;
}

export function ClockTab({
  clockStyle,
  onClockStyleChange,
  showDate,
  onShowDateChange,
  format24,
  onFormat24Change,
  scoreP1,
  scoreP2,
  onScoreChange,
  busy,
  onApplyClock,
  onSyncTime,
  onTimerAction,
  onApplyScores,
}: ClockTabProps) {
  return (
    <div className="space-y-8">
      {/* Clock section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-neutral-100">Clock Face</h3>
          <button
            type="button"
            disabled={busy}
            onClick={onSyncTime}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-orange-400 hover:bg-orange-500/10 transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sync Phone Time</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {CLOCK_STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() => onClockStyleChange(style.id)}
              className={`min-h-[44px] rounded-xl px-3 text-sm font-medium transition-colors ${
                clockStyle === style.id
                  ? 'bg-orange-500 text-neutral-950'
                  : 'bg-[#1b2027] text-neutral-200 hover:bg-[#232933]'
              }`}
            >
              {style.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-1">
          <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm text-neutral-200">
            <input
              type="checkbox"
              checked={format24}
              onChange={(e) => onFormat24Change(e.target.checked)}
              className="h-4 w-4 accent-orange-500"
            />
            <span>24-hour format</span>
          </label>
          <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm text-neutral-200">
            <input
              type="checkbox"
              checked={showDate}
              onChange={(e) => onShowDateChange(e.target.checked)}
              className="h-4 w-4 accent-orange-500"
            />
            <span>Show date</span>
          </label>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={onApplyClock}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-neutral-950 transition-all hover:bg-orange-400 active:scale-[0.99] disabled:opacity-50"
        >
          <Clock className="h-4 w-4" />
          <span>Show Clock on Board</span>
        </button>
      </section>

      {/* Scoreboard section */}
      <section className="space-y-4 border-t border-white/8 pt-6">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-neutral-100">Scoreboard</h3>
          <button
            type="button"
            onClick={() => onScoreChange(0, 0)}
            className="text-xs font-medium text-neutral-400 hover:text-neutral-200 min-h-[32px]"
          >
            Reset 0–0
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/8 bg-[#14171c] p-4">
            <span className="text-xs font-medium text-sky-400">Player 1</span>
            <span className="font-mono text-4xl font-semibold tabular-nums text-white">
              {String(scoreP1).padStart(2, '0')}
            </span>
            <div className="flex w-full items-center gap-2">
              <button
                type="button"
                aria-label="Decrease player 1 score"
                onClick={() => onScoreChange(Math.max(0, scoreP1 - 1), scoreP2)}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#1f252e] text-neutral-100 hover:bg-[#2a313d] active:scale-95"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Increase player 1 score"
                onClick={() => onScoreChange(Math.min(99, scoreP1 + 1), scoreP2)}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#1f252e] text-neutral-100 hover:bg-[#2a313d] active:scale-95"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/8 bg-[#14171c] p-4">
            <span className="text-xs font-medium text-orange-400">Player 2</span>
            <span className="font-mono text-4xl font-semibold tabular-nums text-white">
              {String(scoreP2).padStart(2, '0')}
            </span>
            <div className="flex w-full items-center gap-2">
              <button
                type="button"
                aria-label="Decrease player 2 score"
                onClick={() => onScoreChange(scoreP1, Math.max(0, scoreP2 - 1))}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#1f252e] text-neutral-100 hover:bg-[#2a313d] active:scale-95"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Increase player 2 score"
                onClick={() => onScoreChange(scoreP1, Math.min(99, scoreP2 + 1))}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#1f252e] text-neutral-100 hover:bg-[#2a313d] active:scale-95"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={onApplyScores}
          className="min-h-[46px] w-full rounded-xl border border-white/12 bg-[#1b2027] text-sm font-medium text-neutral-100 hover:bg-[#232933] transition-colors disabled:opacity-50"
        >
          Send Scores ({scoreP1} – {scoreP2})
        </button>
      </section>

      {/* Timer section */}
      <section className="space-y-3 border-t border-white/8 pt-6">
        <h3 className="font-display text-base font-semibold text-neutral-100">Board Timer</h3>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onTimerAction(TimerAction.START)}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#1b2027] text-sm font-medium text-emerald-400 hover:bg-emerald-500/15 transition-colors"
          >
            <Play className="h-4 w-4" />
            <span>Start</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onTimerAction(TimerAction.PAUSE)}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#1b2027] text-sm font-medium text-amber-300 hover:bg-amber-500/15 transition-colors"
          >
            <Pause className="h-4 w-4" />
            <span>Pause</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onTimerAction(TimerAction.STOP)}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#1b2027] text-sm font-medium text-red-400 hover:bg-red-500/15 transition-colors"
          >
            <Square className="h-4 w-4" />
            <span>Stop</span>
          </button>
        </div>
      </section>
    </div>
  );
}
