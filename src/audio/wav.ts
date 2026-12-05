export interface DecodedWav { sampleRate: number; samples: Float32Array }

const tag = (b: Uint8Array, o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

/** Decode a mono 16-bit PCM WAV. Walks RIFF chunks (iOS inserts FLLR padding). */
export function decodeWav(bytes: Uint8Array): DecodedWav {
  const fail = () => { throw new Error('Unsupported WAV'); };
  if (bytes.length < 12 || tag(bytes, 0) !== 'RIFF' || tag(bytes, 8) !== 'WAVE') fail();
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let o = 12;
  let sampleRate = 0;
  let fmtOk = false;
  while (o + 8 <= bytes.length) {
    const id = tag(bytes, o);
    const size = v.getUint32(o + 4, true);
    const body = o + 8;
    if (id === 'fmt ') {
      const format = v.getUint16(body, true);
      const channels = v.getUint16(body + 2, true);
      sampleRate = v.getUint32(body + 4, true);
      const bits = v.getUint16(body + 14, true);
      // 1 = PCM, 0xFFFE = extensible (still PCM16 when bits = 16)
      fmtOk = (format === 1 || format === 0xfffe) && channels === 1 && bits === 16;
      if (!fmtOk) fail();
    } else if (id === 'data') {
      if (!fmtOk) fail();
      const n = Math.floor(Math.min(size, bytes.length - body) / 2);
      const samples = new Float32Array(n);
      for (let i = 0; i < n; i++) samples[i] = v.getInt16(body + i * 2, true) / 32768;
      return { sampleRate, samples };
    }
    o = body + size + (size % 2);
  }
  return fail();
}
