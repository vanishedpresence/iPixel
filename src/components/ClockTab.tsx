import { Clock, Minus, Pause, Play, Plus, RefreshCw, Square } from 'lucide-react';
import { GlassButton, GlassSwitch } from '@zakisheriff/liquid-glass';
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
    <div className="space-y-7">
      {/* Clock section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-zinc-100">Clock Face</h3>
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            disabled={busy}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={onSyncTime}
          >
            Sync Time
          </GlassButton>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {CLOCK_STYLES.map((style) => (
            <GlassButton
              key={style.id}
              type="button"
              size="md"
              variant={clockStyle === style.id ? 'filled' : 'glass'}
              tint="#f4f4f5"
              onClick={() => onClockStyleChange(style.id)}
              style={{ width: '100%' }}
            >
              {style.label}
            </GlassButton>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-2 text-sm text-zinc-200">
            <span>24-hour format</span>
            <GlassSwitch
              checked={format24}
              onChange={onFormat24Change}
              tint="#30d158"
              aria-label="24-hour format"
            />
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-2 text-sm text-zinc-200">
            <span>Show date</span>
            <GlassSwitch
              checked={showDate}
              onChange={onShowDateChange}
              tint="#30d158"
              aria-label="Show date"
            />
          </label>
        </div>

        <GlassButton
          type="button"
          size="lg"
          variant="filled"
          tint="#f4f4f5"
          disabled={busy}
          icon={<Clock className="h-4 w-4" />}
          onClick={onApplyClock}
          style={{ width: '100%' }}
        >
          Show Clock on Board
        </GlassButton>
      </section>

      {/* Scoreboard section */}
      <section className="space-y-4 border-t border-white/10 pt-6">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-zinc-100">Scoreboard</h3>
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            onClick={() => onScoreChange(0, 0)}
          >
            Reset 0–0
          </GlassButton>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-white/12 bg-white/[0.03] p-4">
            <span className="text-xs font-medium text-zinc-200">Player 1</span>
            <span className="font-mono text-4xl font-semibold tabular-nums text-white">
              {String(scoreP1).padStart(2, '0')}
            </span>
            <div className="flex w-full items-center justify-center gap-2.5">
              <GlassButton
                type="button"
                size="md"
                aria-label="Decrease player 1 score"
                icon={<Minus className="h-4 w-4" />}
                onClick={() => onScoreChange(Math.max(0, scoreP1 - 1), scoreP2)}
              />
              <GlassButton
                type="button"
                size="md"
                variant="filled"
                tint="#f4f4f5"
                aria-label="Increase player 1 score"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => onScoreChange(Math.min(99, scoreP1 + 1), scoreP2)}
              />
            </div>
          </div>

          <div className="flex flex-col items-center gap-3 rounded-3xl border border-white/12 bg-white/[0.03] p-4">
            <span className="text-xs font-medium text-zinc-400">Player 2</span>
            <span className="font-mono text-4xl font-semibold tabular-nums text-white">
              {String(scoreP2).padStart(2, '0')}
            </span>
            <div className="flex w-full items-center justify-center gap-2.5">
              <GlassButton
                type="button"
                size="md"
                aria-label="Decrease player 2 score"
                icon={<Minus className="h-4 w-4" />}
                onClick={() => onScoreChange(scoreP1, Math.max(0, scoreP2 - 1))}
              />
              <GlassButton
                type="button"
                size="md"
                variant="filled"
                tint="#e4e4e7"
                aria-label="Increase player 2 score"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => onScoreChange(scoreP1, Math.min(99, scoreP2 + 1))}
              />
            </div>
          </div>
        </div>

        <GlassButton
          type="button"
          size="md"
          variant="glass"
          disabled={busy}
          onClick={onApplyScores}
          style={{ width: '100%' }}
        >
          Send Scores ({scoreP1} – {scoreP2})
        </GlassButton>
      </section>

      {/* Timer section */}
      <section className="space-y-3 border-t border-white/10 pt-6">
        <h3 className="font-display text-base font-semibold text-neutral-100">Board Timer</h3>
        <div className="grid grid-cols-3 gap-2.5">
          <GlassButton
            type="button"
            size="md"
            variant="tinted-filled"
            tint="#30d158"
            disabled={busy}
            icon={<Play className="h-4 w-4" />}
            onClick={() => onTimerAction(TimerAction.START)}
            style={{ width: '100%' }}
          >
            Start
          </GlassButton>
          <GlassButton
            type="button"
            size="md"
            variant="tinted-filled"
            tint="#fbbf24"
            disabled={busy}
            icon={<Pause className="h-4 w-4" />}
            onClick={() => onTimerAction(TimerAction.PAUSE)}
            style={{ width: '100%' }}
          >
            Pause
          </GlassButton>
          <GlassButton
            type="button"
            size="md"
            variant="tinted-filled"
            tint="#ff4f5e"
            disabled={busy}
            icon={<Square className="h-4 w-4" />}
            onClick={() => onTimerAction(TimerAction.STOP)}
            style={{ width: '100%' }}
          >
            Stop
          </GlassButton>
        </div>
      </section>
    </div>
  );
}
