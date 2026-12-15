/** Offline analysis of recorded audio through the very same pipeline as live input. */
import { MicPipeline, Frame, PipelineOptions } from './pipeline';
import { heldNotes, HeldNote } from './range';
import { median, std } from './analysis';

export interface Analysis {
  frames: Frame[];
  onsets: number[];
  durationSec: number;
}

export function analysePcm(pcm: Float32Array, sr: number, opts: PipelineOptions = {}): Analysis {
  const pipe = new MicPipeline({ minHz: 70, maxHz: 1400, ...opts });
  const frames: Frame[] = [];
  const onsets: number[] = [];
  pipe.onFrame = (f) => frames.push(f);
  pipe.onOnset = (t) => onsets.push(t);
  const chunk = 2048;
  for (let i = 0; i < pcm.length; i += chunk) pipe.push(pcm.subarray(i, Math.min(pcm.length, i + chunk)), sr);
  return { frames, onsets, durationSec: pcm.length / sr };
}

export interface TakeSummary {
  durationSec: number;
  activeSec: number;
  voicedRatio: number;
  lowest: number | null;
  highest: number | null;
  /** Median deviation from the nearest semitone (cents): how in tune on average, regardless of target. */
  centsFromGrid: number | null;
  /** Mean absolute deviation from the grid (cents). */
  intonation: number | null;
  /** Mean wobble inside held notes (cents). */
  steadiness: number | null;
  notes: HeldNote[];
  onsetCount: number;
  peak: number;
}

export function summarise(a: Analysis): TakeSummary {
  const active = a.frames.filter((f) => f.rms > 0.01);
  const voiced = a.frames.filter((f) => f.midi !== null && (f.conf ?? f.clarity) >= 0.6);
  const notes = heldNotes(a.frames, 250);
  const grid = voiced.map((f) => (f.midi! - Math.round(f.midi!)) * 100);
  const hop = a.frames.length > 1 ? (a.frames[a.frames.length - 1].t - a.frames[0].t) / (a.frames.length - 1) : 23;
  const mids = notes.map((n) => n.midi);
  return {
    durationSec: a.durationSec,
    activeSec: (active.length * hop) / 1000,
    voicedRatio: active.length ? voiced.length / active.length : 0,
    lowest: mids.length ? Math.round(Math.min(...mids)) : null,
    highest: mids.length ? Math.round(Math.max(...mids)) : null,
    centsFromGrid: grid.length ? Math.round(median(grid)) : null,
    intonation: grid.length ? Math.round(grid.reduce((s, c) => s + Math.abs(c), 0) / grid.length) : null,
    steadiness: notes.length ? Math.round(notes.reduce((s, n) => s + n.stdCents, 0) / notes.length) : null,
    notes,
    onsetCount: a.onsets.length,
    peak: Math.max(0, ...a.frames.map((f) => f.rms)),
  };
}

/** Pitch contour resampled to `n` points (NaN where unvoiced), for overlaying two takes. */
export function contour(a: Analysis, n = 120): number[] {
  const end = a.frames.length ? a.frames[a.frames.length - 1].t : 1;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * end;
    const near = a.frames.filter((f) => Math.abs(f.t - t) < end / n && f.midi !== null);
    out.push(near.length ? median(near.map((f) => f.midi!)) : NaN);
  }
  return out;
}

export interface Comparison {
  /** a − b, positive = a is higher/larger. */
  intonationDelta: number | null;
  steadinessDelta: number | null;
  voicedDelta: number;
  durationDelta: number;
  /** Mean absolute pitch distance (semitones) between the two contours where both are voiced. */
  contourDistance: number | null;
  verdict: string[];
}

export function compareTakes(a: TakeSummary, ac: number[], b: TakeSummary, bc: number[]): Comparison {
  const d = (x: number | null, y: number | null) => (x !== null && y !== null ? x - y : null);
  const pairs: number[] = [];
  for (let i = 0; i < Math.min(ac.length, bc.length); i++) if (!Number.isNaN(ac[i]) && !Number.isNaN(bc[i])) pairs.push(Math.abs(ac[i] - bc[i]));
  const c: Comparison = {
    intonationDelta: d(a.intonation, b.intonation), steadinessDelta: d(a.steadiness, b.steadiness),
    voicedDelta: a.voicedRatio - b.voicedRatio, durationDelta: a.durationSec - b.durationSec,
    contourDistance: pairs.length >= 8 ? pairs.reduce((x, y) => x + y, 0) / pairs.length : null, verdict: [],
  };
  if (c.intonationDelta !== null && Math.abs(c.intonationDelta) >= 3) c.verdict.push(c.intonationDelta < 0 ? `Take A is ${Math.abs(c.intonationDelta)}¢ closer to the note centres.` : `Take B is ${c.intonationDelta}¢ closer to the note centres.`);
  if (c.steadinessDelta !== null && Math.abs(c.steadinessDelta) >= 3) c.verdict.push(c.steadinessDelta < 0 ? `Take A holds notes steadier (${Math.abs(c.steadinessDelta)}¢ less wobble).` : `Take B holds notes steadier (${c.steadinessDelta}¢ less wobble).`);
  if (Math.abs(c.voicedDelta) >= 0.1) c.verdict.push(c.voicedDelta > 0 ? 'Take A has more clearly pitched sound.' : 'Take B has more clearly pitched sound.');
  if (!c.verdict.length) c.verdict.push('The two takes are very similar on these measures.');
  return c;
}
void std;
