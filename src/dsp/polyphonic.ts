/**
 * Polyphonic analysis for guitar: spectral peak picking + an iterative harmonic sieve
 * (estimate the strongest f0, remove its harmonics, repeat), followed by chord recognition
 * from the detected notes. Honest about uncertainty: `recogniseChord` returns `null` unless
 * the evidence is clear and unambiguous.
 */
import { fft } from './fft';
import { CHORD_TYPES } from '@/music/theory';

export interface DetectedNote {
  midi: number; // fractional
  freq: number;
  strength: number; // relative 0..1
}

export interface NoteOptions {
  minHz?: number;
  maxHz?: number;
  maxNotes?: number;
  a4?: number;
  /** Peaks below this fraction of the loudest peak are ignored. */
  floor?: number;
}

interface Peak { f: number; m: number }

function spectrum(buf: Float32Array, sr: number) {
  let n = 1;
  while (n < buf.length) n <<= 1;
  const pad = n < 8192 ? 2 : 1; // zero-pad short windows for finer peak interpolation
  const N = n * pad;
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  for (let i = 0; i < buf.length; i++) re[i] = buf[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (buf.length - 1)));
  fft(re, im);
  const mag = new Float32Array(N / 2);
  for (let k = 0; k < mag.length; k++) mag[k] = Math.hypot(re[k], im[k]);
  return { mag, binHz: sr / N };
}

/** A tonal peak must stand ≥ 14 dB (5×) above the local spectral median — noise peaks never do. */
function prominent(mag: Float32Array, k: number): boolean {
  const a = Math.max(0, k - 40), b = Math.min(mag.length, k + 41);
  const seg = Array.from(mag.subarray(a, b)).sort((x, y) => x - y);
  return mag[k] > 5 * seg[seg.length >> 1];
}

function pickPeaks(mag: Float32Array, binHz: number, minHz: number, maxHz: number, floor: number): Peak[] {
  const lo = Math.max(2, Math.floor(minHz / binHz));
  const hi = Math.min(mag.length - 2, Math.ceil(maxHz / binHz));
  let top = 0;
  for (let k = lo; k <= hi; k++) top = Math.max(top, mag[k]);
  const peaks: Peak[] = [];
  for (let k = lo; k <= hi; k++) {
    if (mag[k] > mag[k - 1] && mag[k] >= mag[k + 1] && mag[k] > top * floor && prominent(mag, k)) {
      // parabolic interpolation on log magnitude
      const a = Math.log(mag[k - 1] + 1e-12), b = Math.log(mag[k] + 1e-12), c = Math.log(mag[k + 1] + 1e-12);
      const d = a - 2 * b + c;
      const off = d !== 0 ? (0.5 * (a - c)) / d : 0;
      peaks.push({ f: (k + off) * binHz, m: mag[k] });
    }
  }
  return peaks;
}

export function detectNotes(buf: Float32Array, sr: number, o: NoteOptions = {}): DetectedNote[] {
  const minHz = o.minHz ?? 70, maxHz = o.maxHz ?? 760, maxNotes = o.maxNotes ?? 6, a4 = o.a4 ?? 440;
  const { mag, binHz } = spectrum(buf, sr);
  let peaks = pickPeaks(mag, binHz, minHz * 0.9, Math.min(sr / 2 - 100, 6000), o.floor ?? 0.02);
  if (!peaks.length) return [];
  const loud = Math.max(...peaks.map((p) => p.m));
  const notes: DetectedNote[] = [];
  const tolRel = 0.018; // ±1.8% ≈ 30 cents harmonic match window
  const findPeak = (f: number, ps: Peak[]) => {
    let best: Peak | null = null;
    for (const p of ps) if (Math.abs(p.f - f) / f < tolRel && (!best || p.m > best.m)) best = p;
    return best;
  };
  for (let iter = 0; iter < maxNotes && peaks.length; iter++) {
    // candidate f0s: each peak and its sub-multiples (÷2, ÷3, ÷4)
    const cands = new Set<number>();
    for (const p of peaks) for (const d of [1, 2, 3, 4]) {
      const f = p.f / d;
      if (f >= minHz && f <= maxHz) cands.add(Math.round(f * 4) / 4);
    }
    let best: { f0: number; score: number; used: Peak[]; fund: Peak | null } | null = null;
    for (const f0 of cands) {
      const H = Math.min(10, Math.floor(Math.min(sr / 2 - 200, 5000) / f0));
      if (H < 3) continue;
      let sum = 0, present = 0;
      const used: Peak[] = [];
      let fund: Peak | null = null;
      for (let h = 1; h <= H; h++) {
        const p = findPeak(h * f0, peaks);
        if (p) { sum += p.m / Math.sqrt(h); present++; used.push(p); if (h === 1) fund = p; }
      }
      // need the fundamental or at least 3 of the first 4 harmonics (guitar low strings often have weak fundamentals)
      const first4 = [1, 2, 3, 4].filter((h) => findPeak(h * f0, peaks)).length;
      if (!fund && (first4 < 3 || f0 > 250)) continue; // high notes always have a real fundamental; only low strings may lack one
      if (present < 3) continue;
      const score = sum * Math.pow(present / H, 1.2);
      if (!best || score > best.score) {
        // refine f0 from used peaks: least-squares through the harmonic series
        let num = 0, den = 0;
        used.forEach((p) => { const h = Math.round(p.f / f0); num += p.f * h; den += h * h; });
        best = { f0: num / den, score, used, fund };
      }
    }
    if (!best) break;
    const strength = best.score / loud;
    if (notes.length && strength < 0.15) break;
    notes.push({ freq: best.f0, midi: 69 + 12 * Math.log2(best.f0 / a4), strength });
    // remove this note's harmonics (and anything within 1.8% of them)
    peaks = peaks.filter((p) => !best!.used.includes(p));
  }
  const top = Math.max(...notes.map((n) => n.strength), 1e-9);
  const seen = new Set<number>();
  return notes.map((n) => ({ ...n, strength: n.strength / top })).filter((n) => {
    const key = Math.round(n.midi);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => a.midi - b.midi);
}

export interface ChordGuess {
  name: string;
  root: number; // pitch class
  type: string;
  confidence: number; // 0..1
  margin: number; // best − runner-up score
  notes: DetectedNote[];
  bass: number | null;
}

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const TYPES = ['maj', 'min', 'dom7', 'maj7', 'min7', 'sus2', 'sus4', 'dim', 'aug', 'add9'];
const W: Record<string, number[]> = { // semitone → importance weight
  maj: [0, 4, 7], min: [0, 3, 7], dom7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], dim: [0, 3, 6], aug: [0, 4, 8], add9: [0, 4, 7, 2],
};

/** Scores every root × chord type against the detected notes; abstains unless the answer is clear. */
export function recogniseFromNotes(notes: DetectedNote[]): ChordGuess | null {
  const pcs = new Map<number, number>();
  for (const n of notes) {
    const pc = ((Math.round(n.midi) % 12) + 12) % 12;
    pcs.set(pc, Math.max(pcs.get(pc) ?? 0, n.strength));
  }
  if (pcs.size < 3) return null;
  const bassMidi = Math.round(notes[0].midi);
  const bassPc = ((bassMidi % 12) + 12) % 12;
  const scored: { root: number; type: string; score: number }[] = [];
  for (let root = 0; root < 12; root++) {
    for (const type of TYPES) {
      const tones = W[type].map((s) => (root + s) % 12);
      let hit = 0, total = 0, extra = 0;
      for (const [pc, st] of pcs) {
        if (tones.includes(pc)) hit += st; else extra += st;
        total += st;
      }
      const missing = tones.filter((t) => !pcs.has(t)).length;
      const coverage = (tones.length - missing) / tones.length;
      let score = (hit / total) * coverage - 0.5 * (extra / total) - (missing > 1 ? 0.25 : 0);
      if (!pcs.has(root)) score -= 0.15;
      if (bassPc === root) score += 0.06;
      else if (!tones.includes(bassPc)) score -= 0.1;
      // prefer simpler chords when scores tie
      score -= TYPES.indexOf(type) * 0.002;
      scored.push({ root, type, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  const second = scored.find((s) => !(W[s.type].map((x) => (s.root + x) % 12).sort().join() === W[best.type].map((x) => (best.root + x) % 12).sort().join()))!;
  const margin = best.score - second.score;
  const confidence = Math.max(0, Math.min(1, best.score)) * Math.min(1, margin / 0.12);
  if (best.score < 0.7 || margin < 0.06) return null;
  const sym = CHORD_TYPES[best.type === 'dom7' ? 'dom7' : best.type]?.symbol ?? '';
  return { name: NAMES[best.root] + sym, root: best.root, type: best.type, confidence, margin, notes, bass: bassPc };
}

export function recogniseChord(buf: Float32Array, sr: number, o: NoteOptions = {}): ChordGuess | null {
  return recogniseFromNotes(detectNotes(buf, sr, o));
}
