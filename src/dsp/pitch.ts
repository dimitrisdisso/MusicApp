/**
 * Monophonic pitch detection (YIN, de Cheveigné & Kawahara 2002).
 * Pure TypeScript, allocation-light, usable on the JS thread today and
 * portable to a C++/JSI worklet later.
 */
export interface PitchResult {
  freq: number;
  clarity: number; // 0..1, 1 = perfectly periodic
}

export interface PitchOptions {
  minHz?: number;
  maxHz?: number;
  threshold?: number;
}

export function rms(buf: ArrayLike<number>, start = 0, end = buf.length): number {
  let s = 0;
  for (let i = start; i < end; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / Math.max(1, end - start));
}

export function detectPitch(buf: Float32Array, sr: number, opts: PitchOptions = {}): PitchResult | null {
  const minHz = opts.minHz ?? 60;
  const maxHz = opts.maxHz ?? 1400;
  const threshold = opts.threshold ?? 0.15;
  const W = Math.floor(buf.length / 2);
  const tauMin = Math.max(2, Math.floor(sr / maxHz));
  const tauMax = Math.min(W - 1, Math.ceil(sr / minHz));
  if (tauMax <= tauMin + 2) return null;

  const d = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    for (let j = 0; j < W; j++) {
      const diff = buf[j] - buf[j + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }
  // cumulative mean normalised difference
  const cm = new Float32Array(tauMax + 1);
  cm[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += d[tau];
    cm[tau] = running === 0 ? 1 : (d[tau] * tau) / running;
  }
  let tau = -1;
  for (let t = tauMin; t < tauMax; t++) {
    if (cm[t] < threshold) {
      while (t + 1 < tauMax && cm[t + 1] < cm[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;
  // parabolic interpolation
  const x0 = tau > 1 ? cm[tau - 1] : cm[tau];
  const x2 = tau + 1 <= tauMax ? cm[tau + 1] : cm[tau];
  const denom = x0 + x2 - 2 * cm[tau];
  const shift = denom !== 0 ? (x0 - x2) / (2 * denom) : 0;
  const better = tau + Math.max(-1, Math.min(1, shift));
  return { freq: sr / better, clarity: Math.max(0, Math.min(1, 1 - cm[tau])) };
}

/**
 * Two-stage YIN: a coarse search on a decimated copy (4× cheaper per halving), then a
 * full-rate refinement around the coarse lag using the normalised squared difference.
 * Keeps sub-cent accuracy at a fraction of the cost — important for battery on phones.
 */
export function detectPitchFast(buf: Float32Array, sr: number, opts: PitchOptions & { decimate?: number } = {}): PitchResult | null {
  const dec = Math.max(1, Math.floor(opts.decimate ?? 2));
  if (dec === 1) return detectPitch(buf, sr, opts);
  const n = Math.floor(buf.length / dec);
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < dec; k++) s += buf[i * dec + k];
    d[i] = s / dec;
  }
  const coarse = detectPitch(d, sr / dec, opts);
  if (!coarse) return null;
  const W = Math.floor(buf.length / 2);
  const tau0 = sr / coarse.freq;
  const lo = Math.max(2, Math.floor(tau0 - dec - 1));
  const hi = Math.min(W, Math.ceil(tau0 + dec + 1));
  if (hi <= lo + 2) return coarse;
  const nd: number[] = [];
  for (let tau = lo; tau <= hi; tau++) {
    let num = 0, den = 0;
    for (let j = 0; j < W; j++) {
      const a = buf[j], b = buf[j + tau];
      num += (a - b) * (a - b);
      den += a * a + b * b;
    }
    nd.push(den > 0 ? num / den : 1);
  }
  let k = 1;
  for (let i = 1; i < nd.length - 1; i++) if (nd[i] < nd[k]) k = i;
  const x0 = nd[k - 1], x1 = nd[k], x2 = nd[k + 1];
  const denom = x0 + x2 - 2 * x1;
  const shift = denom > 1e-12 ? Math.max(-1, Math.min(1, (x0 - x2) / (2 * denom))) : 0;
  const tau = lo + k + shift;
  if (Math.abs(tau - tau0) > dec + 1.5) return coarse;
  return { freq: sr / tau, clarity: coarse.clarity };
}
