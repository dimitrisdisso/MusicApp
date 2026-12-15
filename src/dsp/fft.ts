/** In-place radix-2 FFT plus the chroma/chord-template machinery used for strummed-chord detection. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k];
        const ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr;
        im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr;
        im[i + k + len / 2] = ui - vi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/** 12-bin pitch-class energy profile (80 Hz – 2 kHz), log-compressed. */
export function chroma(buf: Float32Array, sr: number): Float32Array {
  const n = buf.length; // power of two
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  for (let i = 0; i < n; i++) re[i] = buf[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
  fft(re, im);
  const out = new Float32Array(12);
  const lo = Math.ceil((80 * n) / sr);
  const hi = Math.floor((2000 * n) / sr);
  for (let k = lo; k <= hi; k++) {
    const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    const f = (k * sr) / n;
    const midi = 69 + 12 * Math.log2(f / 440);
    const pc = ((Math.round(midi) % 12) + 12) % 12;
    // spectral peaks only: ignore bins smaller than neighbours
    const prev = k > 0 ? Math.hypot(re[k - 1], im[k - 1]) : 0;
    const next = Math.hypot(re[k + 1], im[k + 1]);
    if (mag >= prev && mag >= next) out[pc] += Math.log1p(mag * 50);
  }
  return out;
}

const cosine = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
};

/** Binary template for a set of pitch classes. */
export const templateOf = (pcs: number[]) => {
  const t = new Float32Array(12);
  pcs.forEach((p) => (t[((p % 12) + 12) % 12] = 1));
  return t;
};

/**
 * Does the chroma vector look like this chord? Returns cosine similarity and
 * whether it beats every transposed major/minor/dom7 competitor.
 */
export function matchChord(ch: Float32Array, pcs: number[]): { score: number; best: boolean } {
  const score = cosine(ch, templateOf(pcs));
  const rootPc = pcs[0];
  let best = true;
  const shapes = [[0, 4, 7], [0, 3, 7], [0, 4, 7, 10], [0, 3, 7, 10], [0, 4, 7, 11]];
  const targetKey = pcs.map((p) => ((p % 12) + 12) % 12).sort((a, b) => a - b).join(',');
  for (let r = 0; r < 12; r++) {
    for (const sh of shapes) {
      const cand = sh.map((s) => (r + s) % 12);
      if (cand.slice().sort((a, b) => a - b).join(',') === targetKey) continue;
      if (cosine(ch, templateOf(cand)) > score + 0.02) best = false;
    }
  }
  void rootPc;
  return { score, best };
}
