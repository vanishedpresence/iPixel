import { useEffect, useState } from 'react';
import { Clock, Minus, Pause, Play, Plus, RefreshCw, Square } from 'lucide-react';
import { GlassButton, GlassSegmented, GlassSwitch } from '@zakisheriff/liquid-glass';
import { CLOCK_STYLES, TimerAction } from '../ipixel/constants';

type ClockSubTab = 'clock' | 'score' | 'timer';

const SUB_TABS: ClockSubTab[] = ['clock', 'score', 'timer'];

const CLOCK_ACCENTS = [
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

function formatNowDisplay(now: Date, format24: boolean) {
  let hrs = now.getHours();
  const suffix = format24 ? '' : hrs >= 12 ? ' PM' : ' AM';
  if (!format24) hrs = hrs % 12 || 12;
  const h = String(hrs).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  const dateStr = now.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return { timeStr: `${h}:${m}:${s}${suffix}`, dateStr };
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
  const [subTab, setSubTab] = useState<ClockSubTab>('clock');
  const [now, setNow] = useState(() => new Date());

  // Tick once per second only while viewing the Clock sub-tab
  useEffect(() => {
    if (subTab !== 'clock') return;
    let tid = 0;
    const tick = () => {
      setNow(new Date());
      tid = window.setTimeout(tick, Math.max(200, 1000 - (Date.now() % 1000) + 20));
    };
    tid = window.setTimeout(tick, Math.max(200, 1000 - (Date.now() % 1000) + 20));
    return () => window.clearTimeout(tid);
  }, [subTab]);

  const { timeStr, dateStr } = formatNowDisplay(now, format24);
  const subIndex = Math.max(0, SUB_TABS.indexOf(subTab));
  const activeAccent = CLOCK_ACCENTS[clockStyle % CLOCK_ACCENTS.length];

  return (
    <div className="space-y-5">
      <GlassSegmented
        aria-label="Clock tools"
        className="ipx-seg-full"
        options={['Clock', 'Scoreboard', 'Timer']}
        value={subIndex}
        onChange={(idx) => setSubTab(SUB_TABS[idx])}
      />

      {subTab === 'clock' && (
        <section className="space-y-5">
          {/* Clean live clock readout */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/16 bg-white/[0.025] px-5 py-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activeAccent }}
                />
                <span className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-white">
                  {timeStr}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">
                {dateStr} · Phone time
              </p>
            </div>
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

          {/* Clock face selector */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-medium text-zinc-100">Board Style</h3>
              <span className="text-xs text-zinc-400">
                Face #{clockStyle + 1} · {CLOCK_STYLES[clockStyle]?.label ?? 'Classic'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {CLOCK_STYLES.map((style) => {
                const active = clockStyle === style.id;
                const dotColor = CLOCK_ACCENTS[style.id % CLOCK_ACCENTS.length];
                return (
                  <GlassButton
                    key={style.id}
                    type="button"
                    size="sm"
                    variant={active ? 'filled' : 'glass'}
                    tint="#f4f4f5"
                    aria-pressed={active}
                    onClick={() => onClockStyleChange(style.id)}
                    style={{ width: '100%' }}
                  >
                    <span className="inline-flex items-center justify-center gap-1.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="inline-block h-2 w-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: active ? '#09090b' : dotColor,
                          opacity: active ? 0.5 : 1,
                        }}
                      />
                      <span className="truncate">{style.label}</span>
                    </span>
                  </GlassButton>
                );
              })}
            </div>
            <p className="text-[11px] leading-relaxed text-zinc-400">
              Preview colors match each face index. The actual layout uses your board&apos;s built-in firmware clock faces (1–9).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/14 bg-white/[0.025] px-4 py-2 text-sm text-zinc-200">
              <span>24-hour format</span>
              <GlassSwitch
                checked={format24}
                onChange={onFormat24Change}
                tint="#30d158"
                aria-label="24-hour format"
              />
            </label>
            <label className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/14 bg-white/[0.025] px-4 py-2 text-sm text-zinc-200">
              <span>Show date</span>
              <GlassSwitch
                checked={showDate}
                onChange={onShowDateChange}
                tint="#30d158"
                aria-label="Show date"
              />
            </label>
          </div>

          <div className="space-y-2">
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
              Sync &amp; Show Clock
            </GlassButton>
            <p className="text-center text-[11px] text-zinc-400">
              Automatically sets your exact phone time first, then activates Face #{clockStyle + 1}. Clock runs in active mode only (not stored in a ROM slot).
            </p>
          </div>
        </section>
      )}

      {subTab === 'score' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-zinc-100">Live Scoreboard</h3>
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
            <div className="flex flex-col items-center gap-3 rounded-3xl border border-white/14 bg-white/[0.025] p-4">
              <span className="text-xs font-medium text-sky-300">Player 1</span>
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

            <div className="flex flex-col items-center gap-3 rounded-3xl border border-white/14 bg-white/[0.025] p-4">
              <span className="text-xs font-medium text-orange-300">Player 2</span>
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
            size="lg"
            variant="filled"
            tint="#f4f4f5"
            disabled={busy}
            onClick={onApplyScores}
            style={{ width: '100%' }}
          >
            Send Score ({scoreP1} – {scoreP2})
          </GlassButton>
        </section>
      )}

      {subTab === 'timer' && (
        <section className="space-y-4">
          <div>
            <h3 className="font-display text-base font-semibold text-zinc-100">Board Stopwatch</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Controls the built-in stopwatch timer running on your LED board.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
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
      )}
    </div>
  );
}
