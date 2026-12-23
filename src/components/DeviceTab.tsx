import { useState } from 'react';
import { Bluetooth, Check, Copy, RefreshCw, Smartphone, Unplug } from 'lucide-react';
import {
  COMMON_MATRIX_PRESETS,
  IPIXEL_NOTIFY_UUID,
  IPIXEL_SERVICE_UUID,
  IPIXEL_WRITE_UUID,
} from '../ipixel/constants';
import type { CommandLogEntry, TransportKind } from '../ipixel/bleTransport';
import type { DeviceInfo } from '../ipixel/protocol';

interface DeviceTabProps {
  connected: boolean;
  transportKind: TransportKind;
  nativeAvailable: boolean;
  webBluetoothAvailable: boolean;
  deviceName: string | null;
  deviceInfo: DeviceInfo | null;
  matrixWidth: number;
  matrixHeight: number;
  onMatrixSizeChange: (w: number, h: number) => void;
  writeWithResponse: boolean;
  onWriteWithResponseChange: (val: boolean) => void;
  logs: CommandLogEntry[];
  onClearLogs: () => void;
  onOpenConnect: () => void;
  onDisconnect: () => void;
}

const LOCAL_BUILD_CMD = 'npm install && npm run build && npx cap sync android && cd android && ./gradlew assembleDebug';

export function DeviceTab({
  connected,
  transportKind,
  nativeAvailable,
  webBluetoothAvailable,
  deviceName,
  deviceInfo,
  matrixWidth,
  matrixHeight,
  onMatrixSizeChange,
  writeWithResponse,
  onWriteWithResponseChange,
  logs,
  onClearLogs,
  onOpenConnect,
  onDisconnect,
}: DeviceTabProps) {
  const [copiedCmd, setCopiedCmd] = useState(false);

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
    <div className="space-y-8">
      {/* Connection */}
      <section className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-neutral-100">
              Bluetooth Connection
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              {connected
                ? `Connected to ${deviceName ?? 'iPixel Board'} via ${transportKind === 'capacitor' ? 'Android BLE' : 'Web Bluetooth'}`
                : nativeAvailable
                  ? 'Ready to scan nearby LED boards via Android BLE.'
                  : webBluetoothAvailable
                    ? 'Ready to pair LED boards via Web Bluetooth (Chrome/Edge).'
                    : 'Running in Simulator preview. Open in Chrome or install the Android APK to connect via BLE.'}
            </p>
          </div>
          {connected ? (
            <button
              type="button"
              onClick={onDisconnect}
              className="flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border border-white/12 bg-[#1b2027] px-4 text-sm font-medium text-neutral-100 hover:bg-[#232933] whitespace-nowrap"
            >
              <Unplug className="h-4 w-4" />
              <span>Disconnect</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenConnect}
              className="flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border border-white/12 bg-[#1b2027] px-4 text-sm font-medium text-neutral-100 hover:bg-[#232933] whitespace-nowrap"
            >
              <Bluetooth className="h-4 w-4 text-orange-400" />
              <span>Pair Board</span>
            </button>
          )}
        </div>

        {/* Device specs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-white/8 bg-[#14171c] p-4">
          <div>
            <span className="block text-[11px] text-neutral-500">Matrix Size</span>
            <span className="font-mono text-sm font-medium tabular-nums text-neutral-100">
              {matrixWidth}×{matrixHeight}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-neutral-500">LED Type</span>
            <span className="font-mono text-sm font-medium tabular-nums text-neutral-100">
              {deviceInfo ? `Type ${deviceInfo.ledType}` : 'Auto / Sim'}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-neutral-500">MCU FW</span>
            <span className="font-mono text-sm font-medium tabular-nums text-neutral-100">
              {deviceInfo?.mcuVersion ?? '—'}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-neutral-500">BLE FW</span>
            <span className="font-mono text-sm font-medium tabular-nums text-neutral-100">
              {deviceInfo?.wifiVersion ?? '—'}
            </span>
          </div>
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/8 bg-[#14171c] px-4 py-2">
          <div>
            <span className="block text-sm font-medium text-neutral-200">Write with response</span>
            <span className="block text-xs text-neutral-400">
              Slower per chunk, safer for older boards dropping packets.
            </span>
          </div>
          <input
            type="checkbox"
            checked={writeWithResponse}
            onChange={(e) => onWriteWithResponseChange(e.target.checked)}
            className="h-4 w-4 accent-orange-500 shrink-0"
          />
        </label>
      </section>

      {/* Matrix dimensions selector */}
      <section className="space-y-3 border-t border-white/8 pt-6">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-neutral-100">Board Resolution</h3>
          <span className="text-xs text-neutral-400">Updates automatically on connect</span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {COMMON_MATRIX_PRESETS.map((preset) => {
            const active = preset.width === matrixWidth && preset.height === matrixHeight;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onMatrixSizeChange(preset.width, preset.height)}
                className={`min-h-[42px] rounded-xl font-mono text-xs font-medium tabular-nums transition-colors ${
                  active
                    ? 'bg-orange-500 text-neutral-950'
                    : 'bg-[#1b2027] text-neutral-200 hover:bg-[#232933]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Android APK & GitHub Action info */}
      <section className="space-y-3 border-t border-white/8 pt-6">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-orange-400" />
          <h3 className="font-display text-base font-semibold text-neutral-100">
            Android APK &amp; GitHub Actions
          </h3>
        </div>
        <p className="text-sm leading-relaxed text-neutral-300">
          This project is configured with Capacitor Android BLE and a GitHub Actions workflow at{' '}
          <span className="font-mono text-xs text-orange-300">.github/workflows/build-apk.yml</span>.
          Push to GitHub and open the Actions tab to download the compiled{' '}
          <span className="font-mono text-xs text-neutral-100">iPixel-Controller-debug.apk</span>.
        </p>

        <div className="rounded-xl border border-white/8 bg-[#14171c] p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs text-neutral-400">Local build command</span>
            <button
              type="button"
              onClick={handleCopyCmd}
              className="flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300"
            >
              {copiedCmd ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedCmd ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <code className="block overflow-x-auto whitespace-nowrap slim-scroll font-mono text-xs text-neutral-200 pb-0.5">
            {LOCAL_BUILD_CMD}
          </code>
        </div>

        <div className="space-y-1 text-xs text-neutral-500 font-mono break-all pt-1">
          <p>SVC: {IPIXEL_SERVICE_UUID}</p>
          <p>TX: {IPIXEL_WRITE_UUID}</p>
          <p>RX: {IPIXEL_NOTIFY_UUID}</p>
        </div>
      </section>

      {/* Packet Activity Log */}
      <section className="space-y-3 border-t border-white/8 pt-6">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-neutral-100">Command History</h3>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="flex items-center gap-1 text-xs font-medium text-neutral-400 hover:text-neutral-200 min-h-[32px]"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <p className="rounded-xl border border-white/8 bg-[#14171c] p-4 text-sm text-neutral-500">
            No packets sent yet. Edit text, draw pixels, or change brightness to inspect frames.
          </p>
        ) : (
          <div className="slim-scroll max-h-60 overflow-y-auto divide-y divide-white/6 rounded-xl border border-white/8 bg-[#14171c]">
            {logs.map((entry) => (
              <div key={entry.id} className="px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-neutral-200 truncate">{entry.summary}</span>
                  <span
                    className={`font-mono shrink-0 ${
                      entry.status === 'ok'
                        ? 'text-emerald-400'
                        : entry.status === 'error'
                          ? 'text-red-400'
                          : 'text-amber-300'
                    }`}
                  >
                    {entry.status === 'ok' ? 'SENT' : entry.status === 'error' ? 'ERR' : 'SIM'} ·{' '}
                    {entry.totalBytes}B
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-neutral-500 break-all">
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
