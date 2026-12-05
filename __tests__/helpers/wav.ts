/** Build a PCM16 WAV with an extra LIST chunk before data (like real recorders). */
export function makeWav(samples: number[], rate = 16000, channels = 1): Uint8Array {
  const list = 12; // 'LIST' + size + 4 bytes payload
  const dataBytes = samples.length * 2;
  const buf = new ArrayBuffer(12 + 24 + list + 8 + dataBytes);
  const v = new DataView(buf);
  let o = 0;
  const str = (s: string) => { for (const c of s) v.setUint8(o++, c.charCodeAt(0)); };
  str('RIFF'); v.setUint32(o, buf.byteLength - 8, true); o += 4; str('WAVE');
  str('fmt '); v.setUint32(o, 16, true); o += 4;
  v.setUint16(o, 1, true); o += 2; v.setUint16(o, channels, true); o += 2;
  v.setUint32(o, rate, true); o += 4; v.setUint32(o, rate * 2 * channels, true); o += 4;
  v.setUint16(o, 2 * channels, true); o += 2; v.setUint16(o, 16, true); o += 2;
  str('LIST'); v.setUint32(o, 4, true); o += 4; str('INFO');
  str('data'); v.setUint32(o, dataBytes, true); o += 4;
  for (const s of samples) { v.setInt16(o, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true); o += 2; }
  return new Uint8Array(buf);
}
