import type { Frame } from './pipeline';
import { median, std } from './analysis';
import { midiName } from '@/music/theory';

export interface HeldNote { midi: number; ms: number; stdCents: number; conf: number }

/**
 * Finds sustained notes in a stream of frames: runs of confident pitch that stay within
 * ±`tolCents` of their median for at least `minMs`. Used for range edges and by the recorder analysis.
 */
export function heldNotes(frames: Frame[], minMs = 500, tolCents = 55): HeldNote[] {
  const out: HeldNote[] = [];
  let run: Frame[] = [];
  const flush = () => {
    if (run.length >= 3) {
      const ms = run[run.length - 1].t - run[0].t + 23;
      if (ms >= minMs) {
        const m = run.map((f) => f.midi!);
        out.push({ midi: median(m), ms, stdCents: std(m) * 100, conf: run.reduce((a, f) => a + (f.conf ?? f.clarity), 0) / run.length });
      }
    }
    run = [];
  };
  for (const f of frames) {
    if (f.midi === null || (f.conf ?? f.clarity) < 0.55) { flush(); continue; }
    if (run.length && Math.abs(f.midi - median(run.map((x) => x.midi!))) * 100 > tolCents) flush();
    run.push(f);
  }
  flush();
  return out;
}

export interface RangeEdges { lowest: number; highest: number; lowConf: number; highConf: number }

/** Absolute extremes the voice reached, from held notes only (a cracked squeak is not a note). */
export function rangeEdges(frames: Frame[], minMs = 500): RangeEdges | null {
  const h = heldNotes(frames, minMs).filter((n) => n.conf >= 0.7);
  if (h.length < 2) return null;
  const lo = h.reduce((a, b) => (b.midi < a.midi ? b : a));
  const hi = h.reduce((a, b) => (b.midi > a.midi ? b : a));
  return { lowest: Math.round(lo.midi), highest: Math.round(hi.midi), lowConf: lo.conf, highConf: hi.conf };
}

export interface ProbeResult { midi: number; matched: boolean; meanCents: number | null; stdCents: number | null; reliable: boolean }

/**
 * Comfortable range from a step-by-step probe: the longest run of consecutive probed notes that were
 * matched within tolerance, steadily, with reliable audio. Gaps of one unreliable/unmatched note are tolerated
 * only if flanked by matches on both sides (a single noisy reading shouldn't split a range).
 */
export function comfortableRange(probes: ProbeResult[]): { low: number; high: number } | null {
  const sorted = probes.slice().sort((a, b) => a.midi - b.midi);
  let best: { low: number; high: number } | null = null;
  let cur: { low: number; high: number } | null = null;
  let gap = 0;
  for (const p of sorted) {
    if (p.matched && p.reliable) {
      cur = cur ? { low: cur.low, high: p.midi } : { low: p.midi, high: p.midi };
      gap = 0;
    } else {
      gap++;
      if (gap > 1 || !p.reliable && gap > 1) cur = null;
    }
    if (cur && (!best || cur.high - cur.low > best.high - best.low)) best = { ...cur };
  }
  return best && best.high - best.low >= 2 ? best : null;
}

export interface VoiceType { name: string; low: number; high: number }
export const VOICE_TYPES: VoiceType[] = [
  { name: 'Bass', low: 40, high: 64 }, { name: 'Baritone', low: 45, high: 67 }, { name: 'Tenor', low: 48, high: 72 },
  { name: 'Alto', low: 53, high: 77 }, { name: 'Mezzo-soprano', low: 57, high: 81 }, { name: 'Soprano', low: 60, high: 84 },
];
/** Rough classification by where the comfortable range sits. Always presented as a hint, never a verdict. */
export function voiceTypeHint(low: number, high: number): VoiceType {
  const centre = (low + high) / 2;
  return VOICE_TYPES.reduce((a, b) => (Math.abs((b.low + b.high) / 2 - centre) < Math.abs((a.low + a.high) / 2 - centre) ? b : a));
}
export const rangeLabel = (low: number, high: number) => `${midiName(low)} – ${midiName(high)}`;
export const semitoneSpan = (low: number, high: number) => high - low;
