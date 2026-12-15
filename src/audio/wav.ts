/** 16-bit mono PCM WAV encode/decode plus helpers to move float audio in and out of compact int16 storage. */
export function floatToInt16(x: Float32Array): Int16Array {
  const out = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767)));
  return out;
}
export function int16ToFloat(x: Int16Array): Float32Array {
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] / 32768;
  return out;
}

export function encodeWav(pcm: Float32Array, sampleRate: number): Uint8Array {
  const n = pcm.length;
  const b = new Uint8Array(44 + n * 2);
  const v = new DataView(b.buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  const i16 = floatToInt16(pcm);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, i16[i], true);
  return b;
}

export function decodeWav(bytes: Uint8Array): { pcm: Float32Array; sampleRate: number } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Not a WAV file');
  let o = 12, sampleRate = 44100, ch = 1, bits = 16;
  while (o + 8 <= bytes.length) {
    const id = tag(o), size = v.getUint32(o + 4, true);
    if (id === 'fmt ') { ch = v.getUint16(o + 10, true); sampleRate = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true); }
    if (id === 'data') {
      if (bits !== 16) throw new Error('Only 16-bit WAV supported');
      const frames = Math.floor(Math.min(size, bytes.length - o - 8) / (2 * ch));
      const pcm = new Float32Array(frames);
      for (let i = 0; i < frames; i++) pcm[i] = v.getInt16(o + 8 + i * 2 * ch, true) / 32768; // first channel
      return { pcm, sampleRate };
    }
    o += 8 + size + (size % 2);
  }
  throw new Error('No audio data in WAV');
}

/** Linear-interpolating resampler (good enough for monitoring/analysis of recordings). */
export function resample(x: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return x;
  const n = Math.floor((x.length * to) / from);
  const out = new Float32Array(n);
  const r = from / to;
  for (let i = 0; i < n; i++) {
    const p = i * r, k = Math.floor(p), f = p - k;
    out[i] = x[k] * (1 - f) + (x[Math.min(x.length - 1, k + 1)] ?? 0) * f;
  }
  return out;
}

/** Peak-envelope for waveform drawing: `bins` pairs of [min,max]. */
export function envelope(x: Float32Array, bins: number): Float32Array {
  const out = new Float32Array(bins * 2);
  const step = x.length / bins;
  for (let b = 0; b < bins; b++) {
    let lo = 1, hi = -1;
    const a = Math.floor(b * step), z = Math.min(x.length, Math.floor((b + 1) * step));
    for (let i = a; i < z; i++) { if (x[i] < lo) lo = x[i]; if (x[i] > hi) hi = x[i]; }
    out[b * 2] = z > a ? lo : 0; out[b * 2 + 1] = z > a ? hi : 0;
  }
  return out;
}
