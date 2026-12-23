/**
 * Byte helpers & IEEE 802.3 CRC32 (matches Python binascii.crc32).
 */

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function uint32LE(value: number): Uint8Array {
  const v = value >>> 0;
  return new Uint8Array([
    v & 0xff,
    (v >>> 8) & 0xff,
    (v >>> 16) & 0xff,
    (v >>> 24) & 0xff,
  ]);
}

export function uint16LE(value: number): Uint8Array {
  const v = value & 0xffff;
  return new Uint8Array([v & 0xff, (v >>> 8) & 0xff]);
}

/** Matches Python `_len_prefix_for`: 2-byte LE of (2 + inner.length). */
export function lenPrefixFor(inner: Uint8Array): Uint8Array {
  return uint16LE(2 + inner.length);
}

/** Reverse bit order inside each byte independently. */
export function reverseBitsOrderBytes(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length);
  for (let idx = 0; idx < data.length; idx++) {
    const b = data[idx];
    let r = 0;
    for (let i = 0; i < 8; i++) {
      if ((b >> i) & 1) {
        r |= 1 << (7 - i);
      }
    }
    out[idx] = r;
  }
  return out;
}

export function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export function toHexString(bytes: Uint8Array, sep = ' '): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i++) {
    parts.push(bytes[i].toString(16).padStart(2, '0').toUpperCase());
  }
  return parts.join(sep);
}

export function parseHexColor(color: string, label = 'Color'): [number, number, number] {
  const cleaned = color.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    throw new Error(`${label} must be a 6-character hex color (e.g. FF5500).`);
  }
  return [
    parseInt(cleaned.slice(0, 2), 16),
    parseInt(cleaned.slice(2, 4), 16),
    parseInt(cleaned.slice(4, 6), 16),
  ];
}

export function normalizeHex(color: string): string {
  const cleaned = color.trim().replace(/^#/, '').toLowerCase();
  return /^[0-9a-f]{6}$/.test(cleaned) ? cleaned : 'ffffff';
}

export function chunkBytes(buf: Uint8Array, size: number): Uint8Array[] {
  const chunkSize = Math.max(1, Math.floor(size));
  const chunks: Uint8Array[] = [];
  for (let pos = 0; pos < buf.length; pos += chunkSize) {
    chunks.push(buf.slice(pos, Math.min(pos + chunkSize, buf.length)));
  }
  return chunks;
}
