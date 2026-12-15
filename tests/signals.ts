/** Test signal generators. */
export const SR = 44100;

export function tone(freq: number, seconds: number, opts: { harmonics?: number[]; amp?: number; vibratoHz?: number; vibratoCents?: number; sr?: number } = {}) {
  const sr = opts.sr ?? SR;
  const n = Math.floor(seconds * sr);
  const out = new Float32Array(n);
  const harm = opts.harmonics ?? [1, 0.5, 0.25, 0.12];
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const cents = opts.vibratoHz ? (opts.vibratoCents ?? 0) * Math.sin(2 * Math.PI * opts.vibratoHz * t) : 0;
    const f = freq * Math.pow(2, cents / 1200);
    phase += (2 * Math.PI * f) / sr;
    let v = 0;
    harm.forEach((a, h) => (v += a * Math.sin(phase * (h + 1))));
    out[i] = (opts.amp ?? 0.4) * v / 1.5;
  }
  return out;
}

export function mix(...bufs: Float32Array[]) {
  const n = Math.max(...bufs.map((b) => b.length));
  const out = new Float32Array(n);
  for (const b of bufs) for (let i = 0; i < b.length; i++) out[i] += b[i] / bufs.length * 1.6;
  return out;
}

/** Plucked-style bursts: exponentially decaying tone starting at each time (ms). */
export function pluckTrain(timesMs: number[], seconds: number, freq = 196) {
  const out = new Float32Array(Math.floor(seconds * SR));
  for (const tm of timesMs) {
    const s = Math.floor((tm / 1000) * SR);
    for (let i = 0; s + i < out.length && i < SR * 0.4; i++) out[s + i] += 0.5 * Math.exp(-i / (SR * 0.08)) * Math.sin((2 * Math.PI * freq * i) / SR);
  }
  return out;
}

export const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
