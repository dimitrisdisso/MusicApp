import type { AudioEvent } from '@/audio/types';
import type { Chunk } from '@/audio/sequencer';

export type Accent = 'accent' | 'normal' | 'soft' | 'mute';
export interface MetronomeConfig {
  bpm: number; // beats per minute, where a beat is the time-signature's note value
  beats: number; // numerator
  unit: 4 | 8 | 2; // denominator
  /** Clicks per beat: 1 none, 2 eighths, 3 triplets, 4 sixteenths. */
  subdiv: 1 | 2 | 3 | 4;
  accents: Accent[]; // one per beat
  /** Gain of subdivision clicks relative to normal beats (0 = silent). */
  subLevel: number;
  volume: number;
}

export const TIME_SIGNATURES: { beats: number; unit: 2 | 4 | 8 }[] = [
  { beats: 2, unit: 4 }, { beats: 3, unit: 4 }, { beats: 4, unit: 4 }, { beats: 5, unit: 4 }, { beats: 6, unit: 4 }, { beats: 7, unit: 4 },
  { beats: 3, unit: 8 }, { beats: 5, unit: 8 }, { beats: 6, unit: 8 }, { beats: 7, unit: 8 }, { beats: 9, unit: 8 }, { beats: 12, unit: 8 }, { beats: 2, unit: 2 },
];

/** Sensible default accent pattern, including compound-meter grouping (6/8 = 3+3, 7/8 = 2+2+3, …). */
export function defaultAccents(beats: number, unit: number): Accent[] {
  const groups: Record<string, number[]> = { '6/8': [3, 3], '9/8': [3, 3, 3], '12/8': [3, 3, 3, 3], '7/8': [2, 2, 3], '5/8': [3, 2], '5/4': [3, 2], '7/4': [4, 3], '3/8': [3] };
  const g = groups[`${beats}/${unit}`];
  if (!g) return Array.from({ length: beats }, (_, i) => (i === 0 ? 'accent' : 'normal'));
  const out: Accent[] = Array(beats).fill('soft');
  let i = 0;
  g.forEach((n, k) => { out[i] = k === 0 ? 'accent' : 'normal'; i += n; });
  return out;
}

export const defaultConfig = (): MetronomeConfig => ({ bpm: 100, beats: 4, unit: 4, subdiv: 1, accents: defaultAccents(4, 4), subLevel: 0.55, volume: 0.8 });

export const beatSeconds = (c: Pick<MetronomeConfig, 'bpm'>) => 60 / c.bpm;
export const barSeconds = (c: Pick<MetronomeConfig, 'bpm' | 'beats'>) => (60 / c.bpm) * c.beats;

/** One bar of clicks plus UI marks for every beat (data = {beat, sub}). */
export function metronomeBar(c: MetronomeConfig): Chunk {
  const spb = 60 / c.bpm;
  const events: AudioEvent[] = [];
  const marks: Chunk['marks'] = [];
  for (let b = 0; b < c.beats; b++) {
    const acc = c.accents[b] ?? 'normal';
    marks.push({ t: b * spb, data: { beat: b, sub: 0, accent: acc } });
    if (acc !== 'mute') events.push({ t: b * spb, dur: 0.05, voice: acc === 'accent' ? 'accent' : 'click', gain: c.volume * (acc === 'soft' ? 0.45 : 1) });
    if (c.subdiv > 1 && c.subLevel > 0) {
      for (let s = 1; s < c.subdiv; s++) events.push({ t: b * spb + (s * spb) / c.subdiv, dur: 0.04, voice: 'click', gain: c.volume * c.subLevel * 0.7 });
    }
  }
  return { events, length: c.beats * spb, marks };
}

export const clampBpm = (x: number) => Math.max(20, Math.min(300, Math.round(x * 10) / 10));
