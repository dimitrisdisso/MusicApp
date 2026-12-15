/**
 * Vocal warm-up generator: builds a progressive, range-aware routine of repeated patterns that travel
 * up and back down the singer's range, with tempo/tolerance tightening as the warm-up proceeds.
 */
import type { AudioEvent } from '@/audio/types';
import { mulberry32 } from './rng';

export type WarmupKind = 'hum' | 'fiveNote' | 'arpeggio' | 'descending' | 'fifths' | 'octave' | 'staccato' | 'siren';

export interface PatternDef {
  kind: WarmupKind;
  name: string;
  tip: string;
  offsets: number[]; // semitones above the key note
  beats: number[]; // duration of each note in beats
  difficulty: 1 | 2 | 3;
  glide?: boolean; // siren: continuous slide between offsets
  staccato?: boolean;
  syllable: string;
}

export const PATTERNS: Record<WarmupKind, PatternDef> = {
  hum: { kind: 'hum', name: 'Humming slide', tip: 'Lips closed, teeth apart. Feel the buzz in your nose and lips.', offsets: [0, 2, 4, 2, 0], beats: [1.5, 1, 1.5, 1, 2], difficulty: 1, syllable: 'mm' },
  fiveNote: { kind: 'fiveNote', name: 'Five-note scale', tip: 'Keep each note connected; the vowel stays the same.', offsets: [0, 2, 4, 5, 7, 5, 4, 2, 0], beats: [1, 1, 1, 1, 1.5, 1, 1, 1, 2], difficulty: 1, syllable: 'ah' },
  descending: { kind: 'descending', name: 'Descending sigh', tip: 'Start light and let the pitch fall like a sigh.', offsets: [7, 5, 4, 2, 0], beats: [1, 1, 1, 1, 2], difficulty: 1, syllable: 'oh' },
  arpeggio: { kind: 'arpeggio', name: 'Major arpeggio', tip: 'Aim cleanly for each chord tone — do not slide into them.', offsets: [0, 4, 7, 12, 7, 4, 0], beats: [1, 1, 1, 1.5, 1, 1, 2], difficulty: 2, syllable: 'ee' },
  fifths: { kind: 'fifths', name: 'Fifth leaps', tip: 'Think of the upper note before you jump.', offsets: [0, 7, 0, 7, 0], beats: [1, 1, 1, 1, 2], difficulty: 2, syllable: 'oo' },
  staccato: { kind: 'staccato', name: 'Staccato triad', tip: 'Short, light notes from the diaphragm. Stay relaxed in the throat.', offsets: [0, 4, 7, 4, 0], beats: [0.5, 0.5, 0.5, 0.5, 1], difficulty: 2, staccato: true, syllable: 'ha' },
  octave: { kind: 'octave', name: 'Octave leaps', tip: 'Lift the upper note on a relaxed breath, do not push.', offsets: [0, 12, 0], beats: [1, 2, 2], difficulty: 3, syllable: 'ah' },
  siren: { kind: 'siren', name: 'Siren', tip: 'Glide smoothly through your registers with no breaks.', offsets: [0, 12, 0], beats: [3, 3, 2], difficulty: 3, glide: true, syllable: 'ng' },
};

export const WARMUP_KINDS = Object.keys(PATTERNS) as WarmupKind[];

export interface WarmupConfig {
  kinds?: WarmupKind[];
  /** Singer's range (MIDI). Notes are never generated outside [low, high]. */
  low: number;
  high: number;
  minutes: number;
  /** 1 gentle … 3 demanding: shifts tempo and which patterns appear. */
  intensity?: 1 | 2 | 3;
  seed?: number;
  /** Step size between repeated keys. */
  keyStep?: 1 | 2;
}

export interface WarmupRep {
  index: number;
  kind: WarmupKind;
  name: string;
  tip: string;
  syllable: string;
  keyMidi: number;
  notes: number[]; // absolute MIDI
  beats: number[];
  bpm: number;
  glide: boolean;
  staccato: boolean;
  direction: 'up' | 'down';
  toleranceCents: number;
  /** seconds for the model phrase (without the gap that follows) */
  phraseSec: number;
  /** block number (0-based) – each block is one pattern travelling through the range */
  block: number;
  level: number;
}

export const REP_GAP_SEC = 2.2; // listen → sing gap, rest, breath

const phraseSeconds = (p: PatternDef, bpm: number) => (p.beats.reduce((a, b) => a + b, 0) * 60) / bpm;
/** One rep = model phrase + user phrase + breath gap. */
export const repSeconds = (r: Pick<WarmupRep, 'phraseSec'>) => r.phraseSec * 2 + REP_GAP_SEC;

export function generateWarmup(cfg: WarmupConfig): WarmupRep[] {
  const intensity = cfg.intensity ?? 2;
  const rnd = mulberry32(cfg.seed ?? 7);
  const span = cfg.high - cfg.low;
  if (span < 7) return [];
  const chosen = (cfg.kinds?.length ? cfg.kinds : WARMUP_KINDS).slice().sort((a, b) => PATTERNS[a].difficulty - PATTERNS[b].difficulty || WARMUP_KINDS.indexOf(a) - WARMUP_KINDS.indexOf(b));
  const budget = cfg.minutes * 60;
  const reps: WarmupRep[] = [];
  let used = 0;
  let block = 0;
  const keyStep = cfg.keyStep ?? (span < 14 ? 1 : 2);
  // each pass through the list gets a little brisker and tighter (progressive difficulty)
  for (let pass = 0; used < budget && pass < 6; pass++) {
    for (const kind of chosen) {
      const p = PATTERNS[kind];
      const top = Math.max(...p.offsets);
      const bpm = Math.round((p.staccato ? 84 : p.glide ? 60 : 66) + intensity * 6 + pass * 4 + (p.difficulty - 1) * 3);
      const lowestKey = cfg.low + Math.min(0, Math.min(...p.offsets));
      const highestKey = cfg.high - top;
      if (highestKey < lowestKey) continue;
      // start near the middle of the available keys (gentle), travel up, then come back down
      const mid = Math.round((lowestKey + highestKey) / 2);
      const upKeys: number[] = [];
      for (let k = mid; k <= highestKey; k += keyStep) upKeys.push(k);
      const downKeys: number[] = [];
      for (let k = mid - keyStep; k >= lowestKey; k -= keyStep) downKeys.push(k);
      const order: { k: number; dir: 'up' | 'down' }[] = [...upKeys.map((k) => ({ k, dir: 'up' as const })), ...[...upKeys].reverse().slice(1, 3).map((k) => ({ k, dir: 'down' as const })), ...downKeys.map((k) => ({ k, dir: 'down' as const }))];
      const blockReps: WarmupRep[] = [];
      for (const { k, dir } of order) {
        const rep: WarmupRep = {
          index: 0, kind, name: p.name, tip: p.tip, syllable: p.syllable, keyMidi: k, notes: p.offsets.map((o) => k + o), beats: p.beats, bpm,
          glide: !!p.glide, staccato: !!p.staccato, direction: dir, toleranceCents: Math.max(35, 65 - pass * 8 - (p.difficulty - 1) * 5), phraseSec: phraseSeconds(p, bpm), block, level: pass,
        };
        blockReps.push(rep);
      }
      // fit remaining budget: take as many reps from the block as fit (at least 3 so a pattern is meaningful)
      let n = 0;
      for (const r of blockReps) {
        if (used + repSeconds(r) > budget * 1.04 && n >= 3) break;
        if (used + repSeconds(r) > budget * 1.15 && n >= 1) break;
        reps.push(r); used += repSeconds(r); n++;
      }
      block++;
      if (used >= budget) break;
    }
  }
  void rnd;
  reps.forEach((r, i) => (r.index = i));
  return reps;
}

/** Model-phrase audio: guide tone events for one rep. */
export function repEvents(r: WarmupRep, t0 = 0, voice: AudioEvent['voice'] = 'tone'): AudioEvent[] {
  const spb = 60 / r.bpm;
  const out: AudioEvent[] = [];
  let t = t0;
  r.notes.forEach((m, i) => {
    const dur = r.beats[i] * spb;
    if (r.glide) {
      const to = r.notes[i + 1];
      if (to !== undefined) out.push({ t, dur: r.beats[i] * spb, midi: m, toMidi: to, voice: 'glide', gain: 0.5 });
    } else out.push({ t, dur: r.staccato ? Math.min(dur * 0.55, 0.28) : dur * 0.94, midi: m, voice, gain: 0.5 });
    t += dur;
  });
  return out;
}

/** Timeline of note windows (seconds from phrase start) for scoring. */
export function repWindows(r: WarmupRep): { t: number; dur: number; midi: number; toMidi?: number }[] {
  const spb = 60 / r.bpm;
  let t = 0;
  const out: { t: number; dur: number; midi: number; toMidi?: number }[] = [];
  r.notes.forEach((m, i) => {
    const dur = r.beats[i] * spb;
    if (r.glide) { if (r.notes[i + 1] !== undefined) out.push({ t, dur, midi: m, toMidi: r.notes[i + 1] }); } else out.push({ t, dur, midi: m });
    t += dur;
  });
  return out;
}

export const totalSeconds = (reps: WarmupRep[]) => reps.reduce((a, r) => a + repSeconds(r), 0);
