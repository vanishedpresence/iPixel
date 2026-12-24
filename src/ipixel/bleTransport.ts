/**
 * Unified BLE Transport for iPixel Color LED Matrix boards.
 *
 * Supports:
 *   1. Native Android/iOS APK via @capacitor-community/bluetooth-le
 *   2. Web Bluetooth API (Chrome / Edge / Android Chrome)
 *   3. Virtual Simulator fallback when running without hardware
 *
 * Handles MTU chunking, ACK notifications (0x05 frame), and automatic
 * device info (0x8001) + firmware info (0x8005) negotiation on connect.
 */

import { Capacitor } from '@capacitor/core';
import {
  DEFAULT_ACK_TIMEOUT_MS,
  DEFAULT_CHUNK_SIZE,
  FALLBACK_CHUNK_SIZE,
  IPIXEL_NOTIFY_UUID,
  IPIXEL_SERVICE_UUID,
  IPIXEL_WRITE_UUID,
} from './constants';
import { chunkBytes, toHexString } from './crc32';
import {
  buildGetDeviceInfoCommand,
  buildGetHwInfoCommand,
  parseAckFrame,
  parseDeviceInfo,
  parseHwInfo,
  singleWindowPlan,
  type DeviceInfo,
  type SendPlan,
} from './protocol';

export type TransportKind = 'capacitor' | 'web-bluetooth' | 'simulator';

export interface DiscoveredDevice {
  id: string;
  name: string;
  rssi?: number;
}

export interface CommandLogEntry {
  id: string;
  timestamp: number;
  planId: string;
  summary: string;
  bytesHex: string;
  totalBytes: number;
  windows: number;
  status: 'ok' | 'error' | 'sim';
  durationMs: number;
  error?: string;
}

export interface ExecutionResult {
  success: boolean;
  bytesSent: number;
  durationMs: number;
  error?: string;
}

interface AckWaiter {
  windowResolve: (() => void) | null;
  allResolve: (() => void) | null;
  responseResolve: ((data: Uint8Array) => void) | null;
  windowDone: boolean;
  allDone: boolean;
  reset: () => void;
  onNotify: (data: Uint8Array) => void;
}

function createAckWaiter(): AckWaiter {
  const waiter: AckWaiter = {
    windowResolve: null,
    allResolve: null,
    responseResolve: null,
    windowDone: false,
    allDone: false,
    reset() {
      waiter.windowDone = false;
      waiter.allDone = false;
      waiter.windowResolve = null;
      waiter.allResolve = null;
    },
    onNotify(data: Uint8Array) {
      if (waiter.responseResolve) {
        const cb = waiter.responseResolve;
        waiter.responseResolve = null;
        cb(data);
        return;
      }
      const sig = parseAckFrame(data);
      if (sig === 'window') {
        waiter.windowDone = true;
        const cb = waiter.windowResolve;
        waiter.windowResolve = null;
        if (cb) cb();
      } else if (sig === 'all') {
        waiter.windowDone = true;
        waiter.allDone = true;
        const cbW = waiter.windowResolve;
        const cbA = waiter.allResolve;
        waiter.windowResolve = null;
        waiter.allResolve = null;
        if (cbW) cbW();
        if (cbA) cbA();
      }
    },
  };
  return waiter;
}

function waitWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

// Minimal Web Bluetooth types (avoid relying on extra @types/web-bluetooth package)
interface WebBleDevice {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<WebBleServer>;
    disconnect(): void;
  };
  addEventListener(type: 'gattserverdisconnected', listener: () => void): void;
}
interface WebBleServer {
  getPrimaryService(service: string): Promise<WebBleService>;
}
interface WebBleService {
  getCharacteristic(uuid: string): Promise<WebBleCharacteristic>;
}
interface WebBleCharacteristic {
  writeValueWithResponse(value: BufferSource): Promise<void>;
  writeValueWithoutResponse(value: BufferSource): Promise<void>;
  startNotifications(): Promise<WebBleCharacteristic>;
  stopNotifications(): Promise<WebBleCharacteristic>;
  addEventListener(
    type: 'characteristicvaluechanged',
    listener: (ev: { target: { value?: DataView } }) => void
  ): void;
}
interface NavigatorWithBluetooth {
  bluetooth?: {
    requestDevice(options: {
      filters?: Array<{ namePrefix?: string; services?: string[] }>;
      optionalServices?: string[];
      acceptAllDevices?: boolean;
    }): Promise<WebBleDevice>;
    getDevices?: () => Promise<WebBleDevice[]>;
  };
}

export function detectAvailableTransport(): {
  kind: TransportKind;
  nativeAvailable: boolean;
  webBluetoothAvailable: boolean;
} {
  const nativeAvailable = Capacitor.isNativePlatform();
  const webBluetoothAvailable =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as NavigatorWithBluetooth).bluetooth);
  if (nativeAvailable) {
    return { kind: 'capacitor', nativeAvailable, webBluetoothAvailable };
  }
  if (webBluetoothAvailable) {
    return { kind: 'web-bluetooth', nativeAvailable, webBluetoothAvailable };
  }
  return { kind: 'simulator', nativeAvailable, webBluetoothAvailable };
}

export class IPixelBleSession {
  private kind: TransportKind = 'simulator';
  private deviceId: string | null = null;
  private deviceName: string | null = null;
  private deviceInfo: DeviceInfo | null = null;
  private writeWithResponse = false;
  private chunkSize = DEFAULT_CHUNK_SIZE;
  private ackWaiter = createAckWaiter();
  private connected = false;
  private onDisconnectCb: ((unexpected: boolean) => void) | null = null;

  // Web Bluetooth handles
  private wbDevice: WebBleDevice | null = null;
  private wbWriteChar: WebBleCharacteristic | null = null;
  private wbNotifyChar: WebBleCharacteristic | null = null;

  // Capacitor BLE plugin module (loaded lazily on native)
  private capBle: typeof import('@capacitor-community/bluetooth-le').BleClient | null = null;

  // Queue so BLE writes never interleave/corrupt frames
  private queue: Promise<unknown> = Promise.resolve();

  setOnDisconnect(cb: ((unexpected: boolean) => void) | null): void {
    this.onDisconnectCb = cb;
  }

  setWriteWithResponse(enabled: boolean): void {
    this.writeWithResponse = enabled;
  }

  getState() {
    return {
      connected: this.connected,
      kind: this.kind,
      deviceId: this.deviceId,
      deviceName: this.deviceName,
      deviceInfo: this.deviceInfo,
      chunkSize: this.chunkSize,
    };
  }

  private async ensureCapBle() {
    if (!this.capBle) {
      const mod = await import('@capacitor-community/bluetooth-le');
      this.capBle = mod.BleClient;
      await this.capBle.initialize({ androidNeverForLocation: true });
    }
    return this.capBle;
  }

  /**
   * Scan nearby BLE devices on native Android APK.
   * On Web Bluetooth, requestDevice() handles scanning via the browser picker.
   */
  async scanNativeDevices(options: {
    showAll?: boolean;
    timeoutMs?: number;
    onDevice?: (device: DiscoveredDevice) => void;
  }): Promise<DiscoveredDevice[]> {
    const BleClient = await this.ensureCapBle();
    const found = new Map<string, DiscoveredDevice>();
    const timeoutMs = options.timeoutMs ?? 6000;

    await BleClient.requestLEScan(
      {
        allowDuplicates: false,
      },
      (result) => {
        const name = result.device.name || result.localName || '';
        const matches = options.showAll || name.toUpperCase().includes('LED');
        if (!matches) return;
        const dev: DiscoveredDevice = {
          id: result.device.deviceId,
          name: name || `BLE ${result.device.deviceId.slice(-5)}`,
          rssi: result.rssi,
        };
        if (!found.has(dev.id)) {
          found.set(dev.id, dev);
          options.onDevice?.(dev);
        }
      }
    );

    await new Promise((r) => setTimeout(r, timeoutMs));
    await BleClient.stopLEScan().catch(() => {});
    return Array.from(found.values()).sort((a, b) => (b.rssi ?? -99) - (a.rssi ?? -99));
  }

  async stopScan(): Promise<void> {
    if (this.capBle) {
      await this.capBle.stopLEScan().catch(() => {});
    }
  }

  async connectNative(device: DiscoveredDevice): Promise<DeviceInfo> {
    await this.disconnect();
    const BleClient = await this.ensureCapBle();

    this.kind = 'capacitor';
    this.deviceId = device.id;
    this.deviceName = device.name;

    await BleClient.connect(device.id, () => {
      this.handleUnexpectedDisconnect();
    });

    // Read negotiated MTU on Android for fast image/text transfers
    try {
      const mtu = await BleClient.getMtu(device.id);
      // Leave 3 bytes for ATT header
      this.chunkSize = mtu && mtu > 23 ? Math.min(DEFAULT_CHUNK_SIZE, mtu - 3) : FALLBACK_CHUNK_SIZE;
    } catch {
      this.chunkSize = FALLBACK_CHUNK_SIZE;
    }

    try {
      await BleClient.startNotifications(
        device.id,
        IPIXEL_SERVICE_UUID,
        IPIXEL_NOTIFY_UUID,
        (value) => {
          const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
          this.ackWaiter.onNotify(bytes);
        }
      );
    } catch {
      // Some older panels don't advertise notify cleanly; still attempt writes
    }

    this.connected = true;
    const info = await this.fetchDeviceInfoSafe();
    this.deviceInfo = info;
    return info;
  }

  /** Reconnect directly to a previously paired Android BLE board by ID (ideal after unplug/replug). */
  async reconnectNativeById(deviceId: string, deviceName: string): Promise<DeviceInfo> {
    return this.connectNative({ id: deviceId, name: deviceName });
  }

  private async attachWebBluetoothDevice(device: WebBleDevice): Promise<{
    deviceId: string;
    deviceName: string;
    deviceInfo: DeviceInfo;
  }> {
    if (!device.gatt) {
      throw new Error('Selected Bluetooth device does not expose GATT.');
    }

    device.addEventListener('gattserverdisconnected', () => {
      if (this.wbDevice === device) {
        this.handleUnexpectedDisconnect();
      }
    });

    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(IPIXEL_SERVICE_UUID);
    const writeChar = await service.getCharacteristic(IPIXEL_WRITE_UUID);
    let notifyChar: WebBleCharacteristic | null = null;

    try {
      notifyChar = await service.getCharacteristic(IPIXEL_NOTIFY_UUID);
      notifyChar.addEventListener('characteristicvaluechanged', (ev) => {
        const dv = ev.target.value;
        if (!dv) return;
        const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
        this.ackWaiter.onNotify(bytes);
      });
      await notifyChar.startNotifications();
    } catch {
      notifyChar = null;
    }

    this.kind = 'web-bluetooth';
    this.wbDevice = device;
    this.wbWriteChar = writeChar;
    this.wbNotifyChar = notifyChar;
    this.deviceId = device.id;
    this.deviceName = device.name || 'iPixel LED Matrix';
    this.chunkSize = DEFAULT_CHUNK_SIZE;
    this.connected = true;

    const info = await this.fetchDeviceInfoSafe();
    this.deviceInfo = info;
    return { deviceId: device.id, deviceName: this.deviceName, deviceInfo: info };
  }

  async connectWebBluetooth(acceptAll = false): Promise<{
    deviceId: string;
    deviceName: string;
    deviceInfo: DeviceInfo;
  }> {
    await this.disconnect();
    const nav = navigator as NavigatorWithBluetooth;
    if (!nav.bluetooth) {
      throw new Error('Web Bluetooth is not supported in this browser. Use Chrome/Edge or the Android APK.');
    }

    const requestOptions = acceptAll
      ? {
          acceptAllDevices: true,
          optionalServices: [IPIXEL_SERVICE_UUID],
        }
      : {
          filters: [{ namePrefix: 'LED' }, { services: [IPIXEL_SERVICE_UUID] }],
          optionalServices: [IPIXEL_SERVICE_UUID],
        };

    const device = await nav.bluetooth.requestDevice(requestOptions);
    return this.attachWebBluetoothDevice(device);
  }

  /** Attempt silent Web Bluetooth reconnection via getDevices() when browser grants persistent access. */
  async tryReconnectWebBluetooth(savedDeviceId?: string, savedName?: string): Promise<{
    deviceId: string;
    deviceName: string;
    deviceInfo: DeviceInfo;
  } | null> {
    const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithBluetooth) : null;
    if (!nav?.bluetooth?.getDevices) return null;
    try {
      const devices = await nav.bluetooth.getDevices();
      const target =
        devices.find((d) => savedDeviceId && d.id === savedDeviceId) ??
        devices.find((d) => savedName && d.name === savedName) ??
        devices.find((d) => d.name?.toUpperCase().includes('LED'));
      if (!target) return null;
      await this.disconnect();
      return await this.attachWebBluetoothDevice(target);
    } catch {
      return null;
    }
  }

  private async fetchDeviceInfoSafe(): Promise<DeviceInfo> {
    const fallback: DeviceInfo = {
      deviceType: 138,
      ledType: 10,
      width: 64,
      height: 32,
      mcuVersion: 'unknown',
      wifiVersion: 'unknown',
      hasWifi: false,
      passwordFlag: 255,
    };

    try {
      const plan = singleWindowPlan('get_device_info', buildGetDeviceInfoCommand(), {
        requiresAck: false,
        expectsResponse: 'device_info',
      });
      const resp = await this.executePlanInternal(plan);
      if (!resp) return fallback;
      const info = parseDeviceInfo(resp);

      try {
        const hwPlan = singleWindowPlan('get_hw_info', buildGetHwInfoCommand(), {
          requiresAck: false,
          expectsResponse: 'hw_info',
        });
        const hwResp = await this.executePlanInternal(hwPlan, 3000);
        if (hwResp) {
          const hw = parseHwInfo(hwResp);
          info.mcuVersion = hw.mcuVersion;
          info.wifiVersion = hw.wifiVersion;
        }
      } catch {
        // Firmware query is best-effort per iPixel-CLI
      }
      return info;
    } catch {
      return fallback;
    }
  }

  private handleUnexpectedDisconnect(): void {
    if (!this.connected) return;
    this.connected = false;
    this.wbDevice = null;
    this.wbWriteChar = null;
    this.wbNotifyChar = null;
    this.ackWaiter.reset();
    this.queue = Promise.resolve();
    this.onDisconnectCb?.(true);
  }

  async disconnect(): Promise<void> {
    const prevKind = this.kind;
    const prevId = this.deviceId;
    this.connected = false;

    if (prevKind === 'capacitor' && this.capBle && prevId) {
      await this.capBle
        .stopNotifications(prevId, IPIXEL_SERVICE_UUID, IPIXEL_NOTIFY_UUID)
        .catch(() => {});
      await this.capBle.disconnect(prevId).catch(() => {});
    }

    if (prevKind === 'web-bluetooth') {
      if (this.wbNotifyChar) {
        await this.wbNotifyChar.stopNotifications().catch(() => {});
      }
      if (this.wbDevice?.gatt?.connected) {
        this.wbDevice.gatt.disconnect();
      }
      this.wbDevice = null;
      this.wbWriteChar = null;
      this.wbNotifyChar = null;
    }

    this.kind = 'simulator';
    this.deviceId = null;
    this.deviceName = null;
    this.deviceInfo = null;
    this.ackWaiter.reset();
    this.queue = Promise.resolve();
  }

  private async writeChunkRaw(chunk: Uint8Array): Promise<void> {
    const copy = new Uint8Array(chunk);
    if (this.kind === 'capacitor' && this.capBle && this.deviceId) {
      const dv = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
      if (this.writeWithResponse) {
        await this.capBle.write(this.deviceId, IPIXEL_SERVICE_UUID, IPIXEL_WRITE_UUID, dv);
      } else {
        await this.capBle.writeWithoutResponse(
          this.deviceId,
          IPIXEL_SERVICE_UUID,
          IPIXEL_WRITE_UUID,
          dv
        );
      }
      return;
    }

    if (this.kind === 'web-bluetooth' && this.wbWriteChar) {
      if (this.writeWithResponse) {
        await this.wbWriteChar.writeValueWithResponse(copy);
      } else {
        await this.wbWriteChar.writeValueWithoutResponse(copy);
      }
      return;
    }

    throw new Error('No active BLE connection.');
  }

  private async writeChunkWithRetry(chunk: Uint8Array): Promise<void> {
    try {
      await this.writeChunkRaw(chunk);
    } catch {
      await new Promise((r) => setTimeout(r, 30));
      await this.writeChunkRaw(chunk);
    }
  }

  private async executePlanInternal(
    plan: SendPlan,
    timeoutMs: number = DEFAULT_ACK_TIMEOUT_MS
  ): Promise<Uint8Array | null> {
    let responsePromise: Promise<Uint8Array> | null = null;
    if (plan.expectsResponse) {
      responsePromise = new Promise<Uint8Array>((resolve) => {
        this.ackWaiter.responseResolve = resolve;
      });
    }

    const effectiveChunk = Math.min(plan.chunkSize, this.chunkSize);

    for (const win of plan.windows) {
      this.ackWaiter.reset();

      let chunks = chunkBytes(win.data, effectiveChunk);
      try {
        for (const chunk of chunks) {
          await this.writeChunkWithRetry(chunk);
        }
      } catch (err) {
        // Automatic fallback to 20-byte BLE MTU chunks if write size rejected
        if (effectiveChunk > FALLBACK_CHUNK_SIZE) {
          this.chunkSize = FALLBACK_CHUNK_SIZE;
          chunks = chunkBytes(win.data, FALLBACK_CHUNK_SIZE);
          for (const chunk of chunks) {
            await this.writeChunkWithRetry(chunk);
          }
        } else {
          throw err;
        }
      }

      if (plan.ackPolicy.ackPerWindow && win.requiresAck && !plan.expectsResponse) {
        if (!this.ackWaiter.windowDone) {
          await waitWithTimeout(
            new Promise<void>((resolve) => {
              this.ackWaiter.windowResolve = resolve;
            }),
            timeoutMs,
            `No ACK from device for ${plan.id}`
          );
        }
      }
    }

    if (plan.ackPolicy.ackFinal && !this.ackWaiter.allDone && !plan.expectsResponse) {
      await waitWithTimeout(
        new Promise<void>((resolve) => {
          this.ackWaiter.allResolve = resolve;
        }),
        timeoutMs,
        `No final ACK from device for ${plan.id}`
      );
    }

    if (responsePromise) {
      return await waitWithTimeout(
        responsePromise,
        timeoutMs,
        `Timeout waiting for ${plan.expectsResponse} response`
      );
    }

    return null;
  }

  /**
   * Serialized public execution entry point.
   * Always returns a CommandLogEntry describing the real frame sent.
   */
  sendPlan(plan: SendPlan): Promise<{ result: ExecutionResult; log: CommandLogEntry }> {
    const task = this.queue.then(async () => {
      const start = performance.now();
      const firstBytes = plan.windows[0]?.data ?? new Uint8Array();
      const totalBytes = plan.windows.reduce((sum, w) => sum + w.data.length, 0);
      const hexPreview =
        firstBytes.length > 24
          ? `${toHexString(firstBytes.slice(0, 24))} …`
          : toHexString(firstBytes);

      if (!this.connected) {
        const durationMs = Math.round(performance.now() - start);
        const log: CommandLogEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          planId: plan.id,
          summary: plan.summary ?? plan.id,
          bytesHex: hexPreview,
          totalBytes,
          windows: plan.windows.length,
          status: 'sim',
          durationMs,
        };
        return {
          result: { success: true, bytesSent: totalBytes, durationMs },
          log,
        };
      }

      try {
        await this.executePlanInternal(plan);
        const durationMs = Math.round(performance.now() - start);
        const log: CommandLogEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          planId: plan.id,
          summary: plan.summary ?? plan.id,
          bytesHex: hexPreview,
          totalBytes,
          windows: plan.windows.length,
          status: 'ok',
          durationMs,
        };
        return {
          result: { success: true, bytesSent: totalBytes, durationMs },
          log,
        };
      } catch (err) {
        const durationMs = Math.round(performance.now() - start);
        const msg = err instanceof Error ? err.message : String(err);
        const log: CommandLogEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          planId: plan.id,
          summary: plan.summary ?? plan.id,
          bytesHex: hexPreview,
          totalBytes,
          windows: plan.windows.length,
          status: 'error',
          durationMs,
          error: msg,
        };
        return {
          result: { success: false, bytesSent: 0, durationMs, error: msg },
          log,
        };
      }
    });

    this.queue = task.catch(() => {});
    return task;
  }
}
