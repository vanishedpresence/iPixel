import { useState } from 'react';
import {
  AudioLines,
  Bookmark,
  Clock,
  Image as ImageIcon,
  Layers,
  Plus,
  Trophy,
  Type,
  X,
} from 'lucide-react';
import { GlassButton, GlassCard } from '@zakisheriff/liquid-glass';
import type { SavedScene } from '../ipixel/restore';

interface ScenesBarProps {
  scenes: SavedScene[];
  busy: boolean;
  onSaveScene: (name: string) => void;
  onApplyScene: (scene: SavedScene) => void;
  onDeleteScene: (id: string) => void;
}

function sceneIcon(kind: SavedScene['snapshot']['content']['kind']) {
  switch (kind) {
    case 'text':
      return <Type className="h-3.5 w-3.5 shrink-0 text-zinc-300" />;
    case 'image':
    case 'gif':
      return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-zinc-300" />;
    case 'clock':
      return <Clock className="h-3.5 w-3.5 shrink-0 text-zinc-300" />;
    case 'scoreboard':
      return <Trophy className="h-3.5 w-3.5 shrink-0 text-zinc-300" />;
    case 'rhythm':
    case 'rhythm2':
      return <AudioLines className="h-3.5 w-3.5 shrink-0 text-zinc-300" />;
    case 'slot':
      return <Layers className="h-3.5 w-3.5 shrink-0 text-zinc-300" />;
    default:
      return <Bookmark className="h-3.5 w-3.5 shrink-0 text-zinc-300" />;
  }
}

export function ScenesBar({
  scenes,
  busy,
  onSaveScene,
  onApplyScene,
  onDeleteScene,
}: ScenesBarProps) {
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim() || `Scene ${scenes.length + 1}`;
    onSaveScene(cleaned.slice(0, 24));
    setDraftName('');
    setAdding(false);
  };

  return (
    <GlassCard variant="clear" padding="12px 14px" radius="22px" intensity={5}>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-300 min-w-0">
            <Bookmark className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <span className="truncate">App Presets</span>
            {scenes.length > 0 && (
              <span className="font-mono text-[11px] text-zinc-500">({scenes.length})</span>
            )}
          </div>
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            icon={adding ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            onClick={() => setAdding((v) => !v)}
          >
            {adding ? 'Cancel' : 'Save Preset'}
          </GlassButton>
        </div>

        {adding && (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              autoFocus
              maxLength={24}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Name (e.g. Night Clock, Live)"
              aria-label="Preset name"
              className="glass-field h-9 flex-1 min-w-0 rounded-full px-3.5 text-xs"
            />
            <GlassButton type="submit" size="sm" variant="filled" tint="#f4f4f5">
              Save
            </GlassButton>
          </form>
        )}

        {scenes.length === 0 ? (
          <p className="text-[11px] text-zinc-500 px-0.5">
            Saved in this app for quick re-send. To save directly inside the board&apos;s hardware memory, pick a Board Slot when sending text or images.
          </p>
        ) : (
          <div className="flex items-center gap-2 overflow-x-auto slim-scroll pb-0.5">
            {scenes.map((scene) => (
              <div
                key={scene.id}
                className="group flex shrink-0 items-center rounded-full border border-white/15 bg-white/[0.04] pl-3 pr-1 py-1 transition-colors hover:bg-white/[0.09]"
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onApplyScene(scene)}
                  className="flex items-center gap-1.5 text-xs font-medium text-zinc-100 disabled:opacity-50"
                  title={`Apply "${scene.name}"`}
                >
                  {sceneIcon(scene.snapshot.content.kind)}
                  <span className="max-w-[110px] truncate">{scene.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete scene ${scene.name}`}
                  onClick={() => onDeleteScene(scene.id)}
                  className="ml-1 flex h-6 w-6 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-red-500/20 hover:text-red-300"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </GlassCard>
  );
}
