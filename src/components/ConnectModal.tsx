import { useEffect, useState } from 'react';
import { Bluetooth, Loader2, Search, X } from 'lucide-react';
import { GlassButton, GlassSheet, GlassSwitch } from '@zakisheriff/liquid-glass';
import type { DiscoveredDevice, IPixelBleSession } from '../ipixel/bleTransport';

interface ConnectModalProps {
  open: boolean;
  session: IPixelBleSession;
  nativeAvailable: boolean;
  webBluetoothAvailable: boolean;
  onClose: () => void;
  onConnectedNative: (device: DiscoveredDevice) => Promise<void>;
  onConnectWebBluetooth: (acceptAll: boolean) => Promise<void>;
}

export function ConnectModal({
  open,
  session,
  nativeAvailable,
  webBluetoothAvailable,
  onClose,
  onConnectedNative,
  onConnectWebBluetooth,
}: ConnectModalProps) {
  const [scanning, setScanning] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [devices, setDevices] = useState<DiscoveredDevice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [connectingId, setConnectingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      session.stopScan().catch(() => {});
      setScanning(false);
      setError(null);
      setConnectingId(null);
    }
  }, [open, session]);

  const startNativeScan = async () => {
    setError(null);
    setDevices([]);
    setScanning(true);
    try {
      const list = await session.scanNativeDevices({
        showAll,
        timeoutMs: 7000,
        onDevice: (dev) => {
          setDevices((prev) => (prev.some((p) => p.id === dev.id) ? prev : [...prev, dev]));
        },
      });
      setDevices(list);
      if (list.length === 0) {
        setError('No LED boards found. Move closer or toggle "Show all BLE devices".');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  };

  const handleWebConnect = async () => {
    setError(null);
    setConnectingId('web');
    try {
      await onConnectWebBluetooth(showAll);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.toLowerCase().includes('cancel')) {
        setError(msg);
      }
    } finally {
      setConnectingId(null);
    }
  };

  const handleSelectNative = async (dev: DiscoveredDevice) => {
    setError(null);
    setConnectingId(dev.id);
    try {
      await onConnectedNative(dev);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setConnectingId(null);
    }
  };

  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      aria-label="Connect iPixel Board"
      intensity={6}
      tint="rgba(255,255,255,0.03)"
    >
      <div className="mx-auto w-full max-w-md px-5 pt-2 pb-6 text-zinc-100">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2.5">
            <Bluetooth className="h-5 w-5 text-zinc-200" />
            <h2 className="font-display text-lg font-semibold text-white">
              Connect iPixel Board
            </h2>
          </div>
          <GlassButton
            type="button"
            size="sm"
            variant="clear"
            aria-label="Close connect dialog"
            icon={<X className="h-4 w-4" />}
            onClick={onClose}
          />
        </div>

        <label className="mb-5 flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.04] px-4 py-2 text-sm text-zinc-200">
          <span>Show all BLE devices (not just LED_*)</span>
          <GlassSwitch
            checked={showAll}
            onChange={setShowAll}
            tint="#30d158"
            aria-label="Show all Bluetooth LE devices"
          />
        </label>

        {nativeAvailable ? (
          <div className="space-y-3">
            <GlassButton
              type="button"
              size="lg"
              variant="filled"
              tint="#f4f4f5"
              disabled={scanning}
              icon={scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              onClick={startNativeScan}
              style={{ width: '100%' }}
            >
              {scanning ? 'Scanning nearby boards…' : 'Scan for Boards'}
            </GlassButton>

            {devices.length > 0 && (
              <div className="slim-scroll max-h-56 divide-y divide-white/10 overflow-y-auto rounded-2xl border border-white/12 bg-white/[0.03]">
                {devices.map((dev) => (
                  <button
                    key={dev.id}
                    type="button"
                    disabled={connectingId !== null}
                    onClick={() => handleSelectNative(dev)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2 text-left transition-colors hover:bg-white/10"
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-medium text-zinc-100">
                        {dev.name}
                      </span>
                      <span className="block font-mono text-[11px] text-zinc-400 truncate">
                        {dev.id}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-zinc-200 shrink-0">
                      {connectingId === dev.id ? 'Linking…' : dev.rssi ? `${dev.rssi} dBm` : 'Connect'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : webBluetoothAvailable ? (
          <div className="space-y-4">
            <p className="text-sm text-zinc-300 leading-relaxed">
              Your browser supports Web Bluetooth. Pick your{' '}
              <span className="font-mono text-xs text-zinc-100">LED_BLE_*</span> panel to send real
              commands immediately.
            </p>
            <GlassButton
              type="button"
              size="lg"
              variant="filled"
              tint="#f4f4f5"
              disabled={connectingId !== null}
              icon={connectingId === 'web' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bluetooth className="h-4 w-4" />}
              onClick={handleWebConnect}
              style={{ width: '100%' }}
            >
              {connectingId === 'web' ? 'Connecting…' : 'Open Bluetooth Picker'}
            </GlassButton>
          </div>
        ) : (
          <div className="space-y-2.5 rounded-2xl border border-white/12 bg-white/[0.04] p-4 text-sm text-zinc-200 leading-relaxed">
            <p>
              This browser does not expose Web Bluetooth. To control a physical board, open this app
              in Chrome/Edge or install the Android APK built from GitHub Actions.
            </p>
            <p className="text-xs text-zinc-400">
              You can continue editing and previewing every mode right now in Simulator mode.
            </p>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-2xl border border-red-400/25 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </p>
        )}
      </div>
    </GlassSheet>
  );
}
