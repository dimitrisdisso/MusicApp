/**
 * Physically-motivated test signals. These are inputs to the real DSP, never used by the app.
 *  - karplusStrong: plucked-string model (inharmonic-ish decay, weak fundamental possible)
 *  - voice: glottal pulse train (Rosenberg) through 3 formant resonators, jitter/shimmer, vibrato, breath noise
 *  - noise / pink / hum / room: environmental degradations
 */
export const SR = 44100;

let seed = 1234567;
export const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
export const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += rnd(); return (s - 3) / 0.7071; };
export const resetSeed = (s = 1234567) => { seed = s >>> 0; };
export const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export function karplusStrong(freq: number, seconds: number, opts: { sr?: number; decay?: number; bright?: number; amp?: number } = {}) {
  const sr = opts.sr ?? SR;
  const n = Math.floor(seconds * sr);
  const out = new Float32Array(n);
  const period = sr / freq - 0.5; // the 2-point averaging filter adds half a sample of loop delay
  const L = Math.floor(period);
  const frac = period - L;
  const buf = new Float32Array(L + 2);
  for (let i = 0; i < buf.length; i++) buf[i] = gauss() * 0.5;
  // pre-lowpass the excitation for a rounder pluck
  const b = opts.bright ?? 0.5;
  for (let i = 1; i < buf.length; i++) buf[i] = buf[i] * b + buf[i - 1] * (1 - b);
  const decay = opts.decay ?? 0.999;
  let idx = 0, prevOut = 0;
  const a = (1 - frac) / (1 + frac); // allpass fractional delay
  let apx = 0, apy = 0;
  for (let i = 0; i < n; i++) {
    const cur = buf[idx];
    const nxt = buf[(idx + 1) % L];
    const lp = decay * 0.5 * (cur + nxt);
    const y = a * (lp - apy) + apx; apx = lp; apy = y;
    buf[idx] = y;
    idx = (idx + 1) % L;
    out[i] = cur * (opts.amp ?? 0.6);
    prevOut = cur;
  }
  void prevOut;
  return out;
}

function resonator(f: number, bw: number, sr: number) {
  const r = Math.exp((-Math.PI * bw) / sr);
  const c1 = 2 * r * Math.cos((2 * Math.PI * f) / sr), c2 = -r * r, g = 1 - c1 - c2;
  let y1 = 0, y2 = 0;
  return (x: number) => { const y = g * x + c1 * y1 + c2 * y2; y2 = y1; y1 = y; return y; };
}

const VOWELS: Record<string, [number, number][]> = {
  a: [[730, 90], [1090, 110], [2440, 160]],
  e: [[530, 60], [1840, 90], [2480, 120]],
  i: [[270, 60], [2290, 90], [3010, 120]],
  o: [[570, 70], [840, 80], [2410, 120]],
  u: [[300, 40], [870, 80], [2240, 120]],
};

export function voice(freq: number, seconds: number, opts: { sr?: number; vowel?: string; vibratoHz?: number; vibratoCents?: number; jitter?: number; breath?: number; amp?: number; glideTo?: number } = {}) {
  const sr = opts.sr ?? SR;
  const n = Math.floor(seconds * sr);
  const out = new Float32Array(n);
  const fm = (VOWELS[opts.vowel ?? 'a']).map(([f, bw]) => resonator(f, bw, sr));
  let ph = 0;
  let jit = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const base = opts.glideTo ? freq * Math.pow(opts.glideTo / freq, i / n) : freq;
    const vib = opts.vibratoHz ? (opts.vibratoCents ?? 0) * Math.sin(2 * Math.PI * opts.vibratoHz * t) : 0;
    if (i % 200 === 0) jit = gauss() * (opts.jitter ?? 0.002);
    const f = base * Math.pow(2, vib / 1200) * (1 + jit);
    ph += f / sr;
    if (ph >= 1) ph -= 1;
    // Rosenberg glottal pulse derivative
    const T1 = 0.4, T2 = 0.16;
    let g = 0;
    if (ph < T1) g = 0.5 * (1 - Math.cos((Math.PI * ph) / T1));
    else if (ph < T1 + T2) g = Math.cos((Math.PI * (ph - T1)) / (2 * T2));
    const prevPh = ph - f / sr;
    void prevPh;
    let src = g + (opts.breath ?? 0.01) * gauss();
    let y = 0;
    for (const r of fm) y += r(src);
    out[i] = y;
  }
  // DC removal + normalise
  let mean = 0; for (const v of out) mean += v; mean /= n;
  let pk = 0; for (let i = 0; i < n; i++) { out[i] -= mean; pk = Math.max(pk, Math.abs(out[i])); }
  const gain = (opts.amp ?? 0.3) / (pk || 1);
  for (let i = 0; i < n; i++) out[i] *= gain;
  return out;
}

export function whiteNoise(seconds: number, amp = 0.1, sr = SR) {
  const out = new Float32Array(Math.floor(seconds * sr));
  for (let i = 0; i < out.length; i++) out[i] = amp * gauss() / 2;
  return out;
}
export function pinkNoise(seconds: number, amp = 0.1, sr = SR) {
  const out = new Float32Array(Math.floor(seconds * sr));
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < out.length; i++) {
    const w = gauss() / 2;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = amp * (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.2; b6 = w * 0.115926;
  }
  return out;
}
export function hum(seconds: number, amp = 0.05, f = 50, sr = SR) {
  const out = new Float32Array(Math.floor(seconds * sr));
  for (let i = 0; i < out.length; i++) out[i] = amp * (Math.sin((2 * Math.PI * f * i) / sr) + 0.5 * Math.sin((2 * Math.PI * 2 * f * i) / sr) + 0.3 * Math.sin((2 * Math.PI * 3 * f * i) / sr));
  return out;
}
export function addSignals(...xs: Float32Array[]) {
  const n = Math.max(...xs.map((x) => x.length));
  const out = new Float32Array(n);
  for (const x of xs) for (let i = 0; i < x.length; i++) out[i] += x[i];
  return out;
}
export const scale = (x: Float32Array, g: number) => x.map((v) => v * g);
export const rmsOf = (x: ArrayLike<number>) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, x.length)); };
/** Mix `noise` into `sig` at the given signal-to-noise ratio (dB, by RMS). */
export function withSnr(sig: Float32Array, noise: Float32Array, snrDb: number) {
  const g = rmsOf(sig) / (rmsOf(noise) || 1) / Math.pow(10, snrDb / 20);
  const out = new Float32Array(sig.length);
  for (let i = 0; i < sig.length; i++) out[i] = sig[i] + g * noise[i % noise.length];
  return out;
}
/** Simple room: exponentially decaying noise impulse response convolved with the signal (direct path kept). */
export function room(sig: Float32Array, rt60 = 0.5, wet = 0.4, sr = SR) {
  const len = Math.floor(rt60 * sr * 0.6);
  const ir = new Float32Array(len);
  for (let i = 0; i < len; i++) ir[i] = gauss() * Math.exp((-6.9 * i) / (rt60 * sr)) * 0.05;
  const out = new Float32Array(sig.length);
  // sparse convolution every 3rd tap for speed
  for (let i = 0; i < sig.length; i++) {
    out[i] += sig[i];
    if (Math.abs(sig[i]) < 1e-4) continue;
    for (let k = 40; k < len; k += 3) if (i + k < out.length) out[i + k] += sig[i] * ir[k] * wet * 3;
  }
  return out;
}
export const concat = (...xs: Float32Array[]) => {
  const out = new Float32Array(xs.reduce((a, x) => a + x.length, 0));
  let o = 0; for (const x of xs) { out.set(x, o); o += x.length; }
  return out;
};
export const silence = (sec: number, sr = SR) => new Float32Array(Math.floor(sec * sr));
export function fade(x: Float32Array, ms = 8, sr = SR) {
  const n = Math.floor((ms / 1000) * sr);
  const out = x.slice();
  for (let i = 0; i < n && i < out.length; i++) { const g = i / n; out[i] *= g; out[out.length - 1 - i] *= g; }
  return out;
}
export function chordSignal(midis: number[], seconds: number, strumMs = 30) {
  const out = new Float32Array(Math.floor(seconds * SR));
  midis.forEach((m, i) => {
    const s = karplusStrong(hz(m), seconds, { amp: 0.35 });
    const off = Math.floor(((i * strumMs) / 1000) * SR);
    for (let k = 0; k + off < out.length; k++) out[k + off] += s[k];
  });
  return out;
}
export function feed(pipe: { push(c: Float32Array, sr: number): void }, sig: Float32Array, sr = SR, chunk = 1024) {
  for (let i = 0; i < sig.length; i += chunk) pipe.push(sig.subarray(i, Math.min(sig.length, i + chunk)).slice(), sr);
}
export function writeWavFile(path: string, x: Float32Array, sr = SR) {
  const fs = require('node:fs');
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  fs.writeFileSync(path, b);
}

/** Additive plucked string with exact fundamental: per-harmonic decay, pick-position comb, slight inharmonicity. */
export function pluckedString(freq: number, seconds: number, opts: { sr?: number; tau?: number; pick?: number; weakFundamental?: number; amp?: number; B?: number } = {}) {
  const sr = opts.sr ?? SR;
  const n = Math.floor(seconds * sr);
  const out = new Float32Array(n);
  const tau = opts.tau ?? 1.4;
  const pick = opts.pick ?? 0.18;
  const B = opts.B ?? 0.00008;
  const ks = Math.min(24, Math.floor((sr / 2 - 200) / freq));
  for (let k = 1; k <= ks; k++) {
    const fk = k * freq * Math.sqrt(1 + B * k * k);
    let a = Math.abs(Math.sin(Math.PI * k * pick)) / k;
    if (k === 1) a *= opts.weakFundamental ?? 1;
    const ph = rnd() * 2 * Math.PI;
    const w = (2 * Math.PI * fk) / sr;
    const dk = (1 + 0.35 * k) / tau;
    for (let i = 0; i < n; i++) out[i] += a * Math.exp((-dk * i) / sr) * Math.sin(w * i + ph);
  }
  // fast attack
  const att = Math.floor(0.003 * sr);
  let pk = 0;
  for (let i = 0; i < n; i++) { if (i < att) out[i] *= i / att; pk = Math.max(pk, Math.abs(out[i])); }
  const g = (opts.amp ?? 0.5) / (pk || 1);
  for (let i = 0; i < n; i++) out[i] *= g;
  return out;
}
