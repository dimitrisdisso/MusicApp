/**
 * Pure scoring functions that turn analysis frames / tap times into 0..100 scores
 * plus the diagnostic numbers shown to the player (cents sharp/flat, ms early/late…).
 */
import type { Frame } from './pipeline';
import { matchChord } from './fft';

export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const std = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};
export const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};

/** Signed cents of `midi` relative to `target`; octave-agnostic folds to ±600. */
export function centsOff(midi: number, target: number, octaveAgnostic = false): number {
  let d = (midi - target) * 100;
  if (octaveAgnostic) d = ((((d + 600) % 1200) + 1200) % 1200) - 600;
  return d;
}

export interface HoldResult {
  score: number;
  meanCents: number; // signed bias: + sharp, − flat
  stdCents: number; // wobble
  voiced: number; // 0..1 fraction of frames with a pitch
}

/** Per-frame credit: full inside tolerance, fading to zero at 3× tolerance. */
const credit = (absCents: number, tol: number) => (absCents <= tol ? 1 : clamp(1 - (absCents - tol) / (2 * tol)));

export function scoreHold(frames: Frame[], target: number, tol: number, octaveAgnostic = false): HoldResult {
  if (!frames.length) return { score: 0, meanCents: 0, stdCents: 0, voiced: 0 };
  const voiced = frames.filter((f) => f.midi !== null);
  const cents = voiced.map((f) => centsOff(f.midi!, target, octaveAgnostic));
  let sum = 0;
  voiced.forEach((_f, i) => (sum += credit(Math.abs(cents[i]), tol)));
  return {
    score: Math.round((100 * sum) / frames.length),
    meanCents: Math.round(mean(cents)),
    stdCents: Math.round(std(cents)),
    voiced: voiced.length / frames.length,
  };
}

/** Moving target: `targetAt(tFraction 0..1)` in MIDI. */
export function scoreGlide(frames: Frame[], targetAt: (u: number) => number, tol = 90, octaveAgnostic = false): HoldResult {
  if (!frames.length) return { score: 0, meanCents: 0, stdCents: 0, voiced: 0 };
  const t0 = frames[0].t;
  const span = Math.max(1, frames[frames.length - 1].t - t0);
  let sum = 0;
  const cents: number[] = [];
  for (const f of frames) {
    if (f.midi === null) continue;
    const c = centsOff(f.midi, targetAt((f.t - t0) / span), octaveAgnostic);
    cents.push(c);
    sum += credit(Math.abs(c), tol);
  }
  return { score: Math.round((100 * sum) / frames.length), meanCents: Math.round(mean(cents)), stdCents: Math.round(std(cents)), voiced: cents.length / frames.length };
}

/** Median pitch over sliding windows of `winMs`; used by bends and range finding. */
export function windowMedians(frames: Frame[], winMs: number): { t: number; midi: number; spread: number }[] {
  const v = frames.filter((f) => f.midi !== null);
  const out: { t: number; midi: number; spread: number }[] = [];
  for (let i = 0; i < v.length; i++) {
    const w = v.filter((f) => f.t >= v[i].t && f.t < v[i].t + winMs);
    if (w.length < Math.max(3, (winMs / 23) * 0.7)) continue;
    const m = w.map((f) => f.midi!);
    out.push({ t: v[i].t, midi: median(m), spread: (Math.max(...m) - Math.min(...m)) * 100 });
  }
  return out;
}

export interface BendResult {
  score: number;
  reachedCents: number; // sustained peak relative to start note (cents)
  targetCents: number;
}

/** A bend: play `startMidi`, push up to `startMidi + semitones` and hold ~300 ms. */
export function scoreBend(frames: Frame[], startMidi: number, semitones: number, holdMs = 300): BendResult {
  const wins = windowMedians(frames, holdMs).filter((w) => w.spread < 90);
  const targetCents = semitones * 100;
  if (!wins.length) return { score: 0, reachedCents: 0, targetCents };
  const startWin = wins.find((w) => Math.abs((w.midi - startMidi) * 100) < 60);
  const best = wins.reduce((a, b) => (b.midi > a.midi ? b : a));
  const reached = (best.midi - startMidi) * 100;
  const err = Math.abs(reached - targetCents);
  let score = 100 * clamp(1 - err / 100);
  if (!startWin || startWin.t > best.t) score *= 0.6; // no clean approach from the unbent note
  return { score: Math.round(score), reachedCents: Math.round(reached), targetCents };
}

export interface VibratoResult {
  score: number;
  rateHz: number;
  depthCents: number; // amplitude (half peak-to-peak)
}

export function analyseVibrato(frames: Frame[]): { rateHz: number; depthCents: number; centerMidi: number } {
  const v = frames.filter((f) => f.midi !== null);
  if (v.length < 12) return { rateHz: 0, depthCents: 0, centerMidi: 0 };
  const center = median(v.map((f) => f.midi!));
  const c = v.map((f) => (f.midi! - center) * 100);
  const sm = c.map((_x, i) => mean(c.slice(Math.max(0, i - 1), i + 2)));
  const trend = sm.map((_x, i) => mean(sm.slice(Math.max(0, i - 9), i + 10)));
  const d = sm.map((x, i) => x - trend[i]);
  let crossings = 0;
  for (let i = 1; i < d.length; i++) if (d[i - 1] < 0 && d[i] >= 0) crossings++;
  const dur = (v[v.length - 1].t - v[0].t) / 1000;
  return { rateHz: dur > 0 ? crossings / dur : 0, depthCents: std(d) * Math.SQRT2, centerMidi: center };
}

export function scoreVibrato(frames: Frame[], target: { minRate: number; maxRate: number; minDepth: number; maxDepth: number }): VibratoResult {
  const a = analyseVibrato(frames);
  const dist = (x: number, lo: number, hi: number, soft: number) => (x < lo ? (lo - x) / soft : x > hi ? (x - hi) / soft : 0);
  const rateScore = clamp(1 - dist(a.rateHz, target.minRate, target.maxRate, 2.5));
  const depthScore = clamp(1 - dist(a.depthCents, target.minDepth, target.maxDepth, Math.max(20, target.minDepth)));
  return { score: Math.round(100 * (0.5 * rateScore + 0.5 * depthScore)), rateHz: Math.round(a.rateHz * 10) / 10, depthCents: Math.round(a.depthCents) };
}

export interface BreathResult {
  score: number;
  seconds: number;
  steadiness: number; // 0..1
}

/** Longest run above `thr` RMS, tolerating gaps up to 250 ms. */
export function scoreBreath(frames: Frame[], targetSeconds: number, thr = 0.015): BreathResult {
  let best: Frame[] = [];
  let cur: Frame[] = [];
  let lastLoud = -1;
  for (const f of frames) {
    if (f.rms > thr) {
      if (cur.length && f.t - lastLoud > 250) {
        if (cur.length > best.length) best = cur;
        cur = [];
      }
      cur.push(f);
      lastLoud = f.t;
    }
  }
  if (cur.length > best.length) best = cur;
  if (best.length < 3) return { score: 0, seconds: 0, steadiness: 0 };
  const seconds = (best[best.length - 1].t - best[0].t) / 1000;
  const lv = best.slice(Math.floor(best.length * 0.1)).map((f) => f.rms);
  const cv = std(lv) / Math.max(1e-6, mean(lv));
  const steadiness = clamp(1 - cv / 0.8);
  const score = Math.round(100 * (0.75 * clamp(seconds / targetSeconds) + 0.25 * steadiness));
  return { score, seconds: Math.round(seconds * 10) / 10, steadiness: Math.round(steadiness * 100) / 100 };
}

/** Fraction of chroma frames that match the target chord, with partial credit. */
export function scoreChord(frames: Frame[], pcs: number[]): { score: number; matched: number } {
  const withChroma = frames.filter((f) => f.chroma);
  if (!withChroma.length) return { score: 0, matched: 0 };
  let ok = 0;
  let sum = 0;
  for (const f of withChroma) {
    const m = matchChord(f.chroma!, pcs);
    if (m.best && m.score > 0.8) ok++;
    sum += clamp((m.score - 0.55) / 0.35) * (m.best ? 1 : 0.6);
  }
  return { score: Math.round((100 * sum) / withChroma.length), matched: ok / withChroma.length };
}

export interface TapResult {
  score: number;
  hits: number;
  misses: number;
  extras: number;
  meanErrMs: number; // + late, − early
  stdErrMs: number;
  errors: (number | null)[]; // per expected event, null = missed
}

/** Match taps to expected event times (ms) and score timing. */
export function scoreTaps(expected: number[], taps: number[], tolMs: number): TapResult {
  const used = new Set<number>();
  const errors: (number | null)[] = [];
  let sum = 0;
  for (const e of expected) {
    let bi = -1;
    let bd = Infinity;
    taps.forEach((t, i) => {
      if (used.has(i)) return;
      const d = Math.abs(t - e);
      if (d < bd) {
        bd = d;
        bi = i;
      }
    });
    if (bi >= 0 && bd <= tolMs) {
      used.add(bi);
      const err = taps[bi] - e;
      errors.push(err);
      sum += 1 - Math.abs(err) / tolMs;
    } else errors.push(null);
  }
  const hitErrs = errors.filter((x): x is number => x !== null);
  const extras = taps.length - used.size;
  const n = Math.max(1, expected.length);
  const raw = sum / n - (0.5 * extras) / n;
  return {
    score: Math.round(100 * clamp(raw)),
    hits: hitErrs.length,
    misses: expected.length - hitErrs.length,
    extras,
    meanErrMs: Math.round(mean(hitErrs)),
    stdErrMs: Math.round(std(hitErrs)),
    errors,
  };
}

/** Lowest/highest sustained note: windows of `winMs` whose spread stays under `maxSpread` cents. */
export function extremeStable(frames: Frame[], which: 'low' | 'high', winMs = 600, maxSpread = 70): number | null {
  const w = windowMedians(frames, winMs).filter((x) => x.spread <= maxSpread);
  if (!w.length) return null;
  return which === 'low' ? Math.min(...w.map((x) => x.midi)) : Math.max(...w.map((x) => x.midi));
}

/**
 * Mic-based timing: capture latency is unknown, so find the constant offset
 * (±maxShift) that best explains the player's hits and score *consistency*
 * relative to it. The offset is reported so the UI can tell the player.
 */
export function scoreTapsAligned(expected: number[], taps: number[], tolMs: number, maxShift = 160): TapResult & { shiftMs: number } {
  let best = { shift: 0, r: scoreTaps(expected, taps, tolMs) };
  for (let sh = -maxShift; sh <= maxShift; sh += 5) {
    const r = scoreTaps(expected, taps.map((t) => t - sh), tolMs);
    if (r.score > best.r.score || (r.score === best.r.score && Math.abs(sh) < Math.abs(best.shift))) best = { shift: sh, r };
  }
  return { ...best.r, shiftMs: best.shift };
}
