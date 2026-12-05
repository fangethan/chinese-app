const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64FromBytes(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    out += ABC[a >> 2] + ABC[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : ABC[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : ABC[c & 63];
  }
  return out;
}

export function base64FromUtf8(text: string): string {
  return base64FromBytes(new TextEncoder().encode(text));
}

/** FNV-1a 32-bit, hex. Used for cache file names. */
export function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0') + s.length.toString(16);
}
