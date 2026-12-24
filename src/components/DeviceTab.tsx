import { useRef, useState } from 'react';
import {
  Bluetooth,
  Check,
  Copy,
  Download,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Unplug,
  Upload,
} from 'lucide-react';
import { GlassButton, GlassSwitch } from '@zakisheriff/liquid-glass';
import {
  COMMON_MATRIX_PRESETS,
  IPIXEL_NOTIFY_UUID,
  IPIXEL_SERVICE_UUID,
  IPIXEL_WRITE_UUID,
} from '../ipixel/constants';
import type { CommandLogEntry, TransportKind } from '../ipixel/bleTransport';
import {
  describeGlassTier,
  getGlassTierLabel,
  type GlassTier,
  type GlassTierDetection,
  type GlassTierPreference,
} from '../ipixel/perfTier';
import type { DeviceInfo } from '../ipixel/protocol';
import { describeSnapshot, formatRelativeTime, type BoardSnapshot } from '../ipixel/restore';

interface DeviceTabProps {
  connected: boolean;
  transportKind: TransportKind;
  nativeAvailable: boolean;
  webBluetoothAvailable: boolean;
  deviceName: string | null;
  deviceInfo: DeviceInfo | null;
  lastDeviceName: string;
  matrixWidth: number;
  matrixHeight: number;
  onMatrixSizeChange: (w: number, h: number) => void;
  writeWithResponse: boolean;
  onWriteWithResponseChange: (val: boolean) => void;
  autoRestore: boolean;
  onAutoRestoreChange: (val: boolean) => void;
  autoReconnect: boolean;
  onAutoReconnectChange: (val: boolean) => void;
  syncClockOnConnect: boolean;
  onSyncClockOnConnectChange: (val: boolean) => void;
  lastSnapshot: BoardSnapshot | null;
  restoring: boolean;
  onRestoreNow: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  glassTierPref: GlassTierPreference;
  activeGlassTier: GlassTier;
  glassDetection: GlassTierDetection;
  onGlassTierPrefChange: (pref: GlassTierPreference) => void;
  logs: CommandLogEntry[];
  onClearLogs: () => void;
  onOpenConnect: () => void;
  onDisconnect: () => void;
}

const GLASS_TIER_OPTIONS: Array<{ id: GlassTierPreference; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'ultra', label: 'Full' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'lite', label: 'Lite' },
];

const LOCAL_BUILD_CMD = 'npm install && npm run build && npx cap sync android && cd android && ./gradlew assembleDebug';

export function DeviceTab({
  connected,
  transportKind,
  nativeAvailable,
  webBluetoothAvailable,
  deviceName,
  deviceInfo,
  lastDeviceName,
  matrixWidth,
  matrixHeight,
  onMatrixSizeChange,
  writeWithResponse,
  onWriteWithResponseChange,
  autoRestore,
  onAutoRestoreChange,
  autoReconnect,
  onAutoReconnectChange,
  syncClockOnConnect,
  onSyncClockOnConnectChange,
  lastSnapshot,
  restoring,
  onRestoreNow,
  onExportBackup,
  onImportBackup,
  glassTierPref,
  activeGlassTier,
  glassDetection,
  onGlassTierPrefChange,
  logs,
  onClearLogs,
  onOpenConnect,
  onDisconnect,
}: DeviceTabProps) {
  const [copiedCmd, setCopiedCmd] = useState(false);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  const handleCopyCmd = async () => {
    try {
      await navigator.clipboard.writeText(LOCAL_BUILD_CMD);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="space-y-7">
      {/* Connection */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-[180px]">
            <h3 className="font-display text-base font-semibold text-zinc-100">
              Bluetooth Connection
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
              {connected
                ? `Connected to ${deviceName ?? 'iPixel Board'} via ${transportKind === 'capacitor' ? 'Android BLE' : 'Web Bluetooth'}`
                : nativeAvailable
                  ? lastDeviceName
                    ? `Last paired: ${lastDeviceName}. Ready to reconnect via Android BLE.`
                    : 'Ready to scan nearby LED boards via Android BLE.'
                  : webBluetoothAvailable
                    ? lastDeviceName
                      ? `Last paired: ${lastDeviceName}. Click Pair Board to reconnect.`
                      : 'Ready to pair LED boards via Web Bluetooth (Chrome/Edge).'
                    : 'Running in Simulator preview. Open in Chrome or install the Android APK to connect via BLE.'}
            </p>
          </div>
          <div className="shrink-0">
            {connected ? (
              <GlassButton
                type="button"
                size="sm"
                variant="glass"
                icon={<Unplug className="h-3.5 w-3.5" />}
                onClick={onDisconnect}
                style={{ whiteSpace: 'nowrap' }}
              >
                Disconnect
              </GlassButton>
            ) : (
              <GlassButton
                type="button"
                size="sm"
                variant="filled"
                tint="#f4f4f5"
                icon={<Bluetooth className="h-3.5 w-3.5" />}
                onClick={onOpenConnect}
                style={{ whiteSpace: 'nowrap' }}
              >
                Pair Board
              </GlassButton>
            )}
          </div>
        </div>

        {/* Device specs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-3xl border border-white/12 bg-white/[0.03] p-4">
          <div>
            <span className="block text-[11px] text-zinc-400">Matrix Size</span>
            <span className="font-mono text-sm font-medium tabular-nums text-zinc-100">
              {matrixWidth}×{matrixHeight}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-zinc-400">LED Type</span>
            <span className="font-mono text-sm font-medium tabular-nums text-zinc-100">
              {deviceInfo ? `Type ${deviceInfo.ledType}` : 'Auto / Sim'}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-zinc-400">MCU FW</span>
            <span className="font-mono text-sm font-medium tabular-nums text-zinc-100">
              {deviceInfo?.mcuVersion ?? '—'}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-zinc-400">BLE FW</span>
            <span className="font-mono text-sm font-medium tabular-nums text-zinc-100">
              {deviceInfo?.wifiVersion ?? '—'}
            </span>
          </div>
        </div>

        <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-2.5">
          <div>
            <span className="block text-sm font-medium text-zinc-100">Write with response</span>
            <span className="block text-xs text-zinc-400">
              Slower per chunk, safer for older boards dropping packets.
            </span>
          </div>
          <GlassSwitch
            checked={writeWithResponse}
            onChange={onWriteWithResponseChange}
            tint="#30d158"
            aria-label="Write with response"
          />
        </label>
      </section>

      {/* Board Memory & Auto-Restore */}
      <section className="space-y-3.5 border-t border-white/10 pt-6">
        <div>
          <h3 className="font-display text-base font-semibold text-zinc-100">
            Memory &amp; Auto-Restore
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
            When unplugged, the board clears its display. Keep these enabled to automatically push
            your exact image, text, clock, brightness, and rotation back on reconnect.
          </p>
        </div>

        <div className="rounded-2xl border border-white/14 bg-white/[0.035] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <span className="block text-[11px] uppercase tracking-wider text-zinc-500">
              Last saved board state
            </span>
            <span className="block truncate text-sm font-medium text-zinc-100 mt-0.5">
              {describeSnapshot(lastSnapshot)}
            </span>
            {lastSnapshot && (
              <span className="block font-mono text-[11px] text-zinc-400 mt-0.5">
                Saved {formatRelativeTime(lastSnapshot.updatedAt)}
              </span>
            )}
          </div>
          <GlassButton
            type="button"
            size="sm"
            variant="filled"
            tint="#f4f4f5"
            disabled={!lastSnapshot || restoring}
            icon={<RotateCcw className={`h-3.5 w-3.5 ${restoring ? 'animate-spin' : ''}`} />}
            onClick={onRestoreNow}
          >
            {restoring ? 'Restoring…' : 'Restore Now'}
          </GlassButton>
        </div>

        <div className="space-y-2.5">
          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-2.5">
            <div>
              <span className="block text-sm font-medium text-zinc-100">Auto-restore on connect</span>
              <span className="block text-xs text-zinc-400">
                Replays power, brightness, orientation, and active display automatically.
              </span>
            </div>
            <GlassSwitch
              checked={autoRestore}
              onChange={onAutoRestoreChange}
              tint="#30d158"
              aria-label="Auto-restore on connect"
            />
          </label>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-2.5">
            <div>
              <span className="block text-sm font-medium text-zinc-100">Auto-reconnect if unplugged</span>
              <span className="block text-xs text-zinc-400">
                Watches for the board to power back on and links automatically.
              </span>
            </div>
            <GlassSwitch
              checked={autoReconnect}
              onChange={onAutoReconnectChange}
              tint="#30d158"
              aria-label="Auto-reconnect if unplugged"
            />
          </label>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-2.5">
            <div>
              <span className="block text-sm font-medium text-zinc-100">Sync clock on connect</span>
              <span className="block text-xs text-zinc-400">
                Sets the board&apos;s internal clock to your phone&apos;s exact time.
              </span>
            </div>
            <GlassSwitch
              checked={syncClockOnConnect}
              onChange={onSyncClockOnConnectChange}
              tint="#30d158"
              aria-label="Sync clock on connect"
            />
          </label>
        </div>

        <input
          ref={backupFileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportBackup(f);
            e.target.value = '';
          }}
        />
        <div className="flex items-center gap-2.5 pt-1">
          <div className="flex-1 min-w-0">
            <GlassButton
              type="button"
              size="sm"
              variant="clear"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={onExportBackup}
              style={{ width: '100%' }}
            >
              Export Backup
            </GlassButton>
          </div>
          <div className="flex-1 min-w-0">
            <GlassButton
              type="button"
              size="sm"
              variant="clear"
              icon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => backupFileRef.current?.click()}
              style={{ width: '100%' }}
            >
              Import Backup
            </GlassButton>
          </div>
        </div>
      </section>

      {/* Display & Liquid Glass Optimization */}
      <section className="space-y-3 border-t border-white/10 pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-zinc-100">
            Display &amp; Performance
          </h3>
          <span className="font-mono text-[11px] text-zinc-400">
            {glassDetection.deviceLabel} · {getGlassTierLabel(activeGlassTier)}
          </span>
        </div>
        <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-3.5 space-y-2.5">
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Liquid Glass performance tier">
            {GLASS_TIER_OPTIONS.map((opt) => {
              const active = glassTierPref === opt.id;
              return (
                <GlassButton
                  key={opt.id}
                  type="button"
                  size="sm"
                  variant={active ? 'filled' : 'glass'}
                  tint="#f4f4f5"
                  aria-pressed={active}
                  onClick={() => onGlassTierPrefChange(opt.id)}
                  style={{ width: '100%', paddingInline: '6px', fontSize: '12px' }}
                >
                  {opt.label}
                </GlassButton>
              );
            })}
          </div>
          <p className="text-xs leading-relaxed text-zinc-400">
            {describeGlassTier(activeGlassTier)}
            {glassTierPref === 'auto' ? ` (Auto: ${glassDetection.reason})` : ''}
          </p>
        </div>
      </section>

      {/* Matrix dimensions selector */}
      <section className="space-y-3 border-t border-white/10 pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <h3 className="font-display text-base font-semibold text-zinc-100 whitespace-nowrap">
            Board Resolution
          </h3>
          <span className="text-xs text-zinc-400">Updates automatically on connect</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {COMMON_MATRIX_PRESETS.map((preset) => {
            const active = preset.width === matrixWidth && preset.height === matrixHeight;
            return (
              <GlassButton
                key={preset.id}
                type="button"
                size="sm"
                variant={active ? 'filled' : 'glass'}
                tint="#f4f4f5"
                onClick={() => onMatrixSizeChange(preset.width, preset.height)}
                style={{ width: '100%', paddingInline: '4px', fontFamily: 'var(--font-mono)', fontSize: '12px' }}
              >
                {preset.label}
              </GlassButton>
            );
          })}
        </div>
      </section>

      {/* Android APK & GitHub Action info */}
      <section className="space-y-3 border-t border-white/10 pt-6">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-zinc-200" />
          <h3 className="font-display text-base font-semibold text-zinc-100">
            Android APK &amp; GitHub Actions
          </h3>
        </div>
        <p className="text-sm leading-relaxed text-zinc-300">
          Configured with Capacitor Android BLE and a GitHub Actions workflow at{' '}
          <span className="font-mono text-xs text-zinc-100">.github/workflows/build-apk.yml</span>.
          Push to GitHub and open the Actions tab to download{' '}
          <span className="font-mono text-xs text-zinc-100">iPixel-Controller-debug.apk</span>.
        </p>

        <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs text-zinc-400">Local build command</span>
            <GlassButton
              type="button"
              size="sm"
              variant="clear"
              icon={copiedCmd ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              onClick={handleCopyCmd}
            >
              {copiedCmd ? 'Copied' : 'Copy'}
            </GlassButton>
          </div>
          <code className="block overflow-x-auto whitespace-nowrap slim-scroll font-mono text-xs text-zinc-200 pb-0.5">
            {LOCAL_BUILD_CMD}
          </code>
        </div>

        <div className="space-y-1 text-xs text-zinc-400 font-mono break-all pt-1">
          <p>SVC: {IPIXEL_SERVICE_UUID}</p>
          <p>TX: {IPIXEL_WRITE_UUID}</p>
          <p>RX: {IPIXEL_NOTIFY_UUID}</p>
        </div>
      </section>

      {/* Packet Activity Log */}
      <section className="space-y-3 border-t border-white/10 pt-6">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-zinc-100">Command History</h3>
          {logs.length > 0 && (
            <GlassButton
              type="button"
              size="sm"
              variant="clear"
              icon={<RefreshCw className="h-3 w-3" />}
              onClick={onClearLogs}
            >
              Clear
            </GlassButton>
          )}
        </div>

        {logs.length === 0 ? (
          <p className="rounded-2xl border border-white/12 bg-white/[0.03] p-4 text-sm text-zinc-400">
            No packets sent yet. Edit text, draw pixels, or change brightness to inspect frames.
          </p>
        ) : (
          <div className="slim-scroll max-h-60 overflow-y-auto divide-y divide-white/8 rounded-2xl border border-white/12 bg-white/[0.03]">
            {logs.map((entry) => (
              <div key={entry.id} className="px-4 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-zinc-100 truncate">{entry.summary}</span>
                  <span
                    className={`font-mono shrink-0 ${
                      entry.status === 'ok'
                        ? 'text-emerald-300'
                        : entry.status === 'error'
                          ? 'text-red-300'
                          : 'text-zinc-300'
                    }`}
                  >
                    {entry.status === 'ok' ? 'SENT' : entry.status === 'error' ? 'ERR' : 'SIM'} ·{' '}
                    {entry.totalBytes}B
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-zinc-400 break-all">
                  {entry.bytesHex}
                </p>
                {entry.error && <p className="mt-1 text-[11px] text-red-300">{entry.error}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
