import { useEffect, useState } from 'react';
import { Bluetooth, Loader2, Search, X } from 'lucide-react';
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

  if (!open) return null;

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
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-white/10 bg-[#14171c] p-5 sm:p-6 text-neutral-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15 sm:hidden" />

        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            <Bluetooth className="h-5 w-5 text-orange-400" />
            <h2 id="connect-modal-title" className="font-display text-lg font-semibold">
              Connect iPixel Board
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close connect dialog"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-neutral-400 hover:bg-white/8 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <label className="mb-4 flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm text-neutral-300">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(e) => setShowAll(e.target.checked)}
            className="h-4 w-4 accent-orange-500"
          />
          <span>Show all Bluetooth LE devices (not just LED_*)</span>
        </label>

        {nativeAvailable ? (
          <div className="space-y-3">
            <button
              type="button"
              disabled={scanning}
              onClick={startNativeScan}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 text-sm font-semibold text-neutral-950 hover:bg-orange-400 disabled:opacity-60"
            >
              {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span>{scanning ? 'Scanning nearby boards…' : 'Scan for Boards'}</span>
            </button>

            {devices.length > 0 && (
              <div className="slim-scroll max-h-56 divide-y divide-white/8 overflow-y-auto rounded-xl border border-white/10 bg-[#0d0f12]">
                {devices.map((dev) => (
                  <button
                    key={dev.id}
                    type="button"
                    disabled={connectingId !== null}
                    onClick={() => handleSelectNative(dev)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-white/5 transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-medium text-neutral-100">
                        {dev.name}
                      </span>
                      <span className="block font-mono text-[11px] text-neutral-500 truncate">
                        {dev.id}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-neutral-400 shrink-0">
                      {connectingId === dev.id ? 'Linking…' : dev.rssi ? `${dev.rssi} dBm` : 'Connect'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : webBluetoothAvailable ? (
          <div className="space-y-3">
            <p className="text-sm text-neutral-300 leading-relaxed">
              Your browser supports Web Bluetooth. Click below to pick your{' '}
              <span className="font-mono text-xs text-neutral-100">LED_BLE_*</span> panel and
              send real commands immediately.
            </p>
            <button
              type="button"
              disabled={connectingId !== null}
              onClick={handleWebConnect}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 text-sm font-semibold text-neutral-950 hover:bg-orange-400 disabled:opacity-60"
            >
              {connectingId === 'web' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Bluetooth className="h-4 w-4" />
              )}
              <span>{connectingId === 'web' ? 'Connecting…' : 'Open Bluetooth Picker'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3 rounded-xl border border-white/10 bg-[#0d0f12] p-4 text-sm text-neutral-300 leading-relaxed">
            <p>
              This browser does not expose Web Bluetooth. To control a physical board, either open
              this app in Chrome/Edge or install the built Android APK (see the Device tab for the
              GitHub Actions build).
            </p>
            <p className="text-xs text-neutral-500">
              You can continue editing and previewing every mode right now in Simulator mode.
            </p>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
