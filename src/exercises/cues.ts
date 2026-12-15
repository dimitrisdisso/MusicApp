import type { AudioEvent } from '@/audio/types';
import { Chord, KeyDef, chordFromNumeral, chordMidi } from '@/music/theory';

export const seq = (midis: number[], dur = 0.6, gap = 0.05, voice: AudioEvent['voice'] = 'tone', t0 = 0): AudioEvent[] =>
  midis.map((m, i) => ({ t: t0 + i * (dur + gap), dur, midi: m, voice }));

export const together = (midis: number[], dur = 1.2, voice: AudioEvent['voice'] = 'tone', t0 = 0, gain = 0.4): AudioEvent[] =>
  midis.map((m) => ({ t: t0, dur, midi: m, voice, gain }));

export const arpeggio = (midis: number[], dur = 0.5, voice: AudioEvent['voice'] = 'tone', t0 = 0): AudioEvent[] => seq(midis, dur, 0, voice, t0);

export const strum = (midis: number[], dur = 1.6, t0 = 0, voice: AudioEvent['voice'] = 'pluck'): AudioEvent[] =>
  midis.map((m, i) => ({ t: t0 + i * 0.022, dur, midi: m, voice, gain: 0.35 }));

export function chordEvents(c: Chord, t0: number, dur: number, low = 48, voice: AudioEvent['voice'] = 'tone'): AudioEvent[] {
  const m = chordMidi(c, low);
  return [...m.map((x) => ({ t: t0, dur, midi: x, voice, gain: 0.3 }) as AudioEvent), { t: t0, dur, midi: m[0] - 12, voice, gain: 0.35 }];
}

export function progressionEvents(key: KeyDef, numerals: string[], barSec = 1.4, low = 52, voice: AudioEvent['voice'] = 'tone'): AudioEvent[] {
  return numerals.flatMap((n, i) => chordEvents(chordFromNumeral(key, n), i * barSec, barSec * 0.95, low, voice));
}

/** A metronome click track. */
export function clickTrack(bpm: number, beats: number, beatsPerBar = 4, accentEvery = beatsPerBar, t0 = 0): AudioEvent[] {
  const spb = 60 / bpm;
  return Array.from({ length: beats }, (_, i) => ({ t: t0 + i * spb, dur: 0.05, voice: (i % accentEvery === 0 ? 'accent' : 'click') as AudioEvent['voice'] }));
}

/** Pattern given as beat positions inside one bar, repeated for `bars`. */
export function patternEvents(bpm: number, beatsPerBar: number, pattern: number[], bars: number, voice: AudioEvent['voice'] = 'tone', midi = 72, t0 = 0, barOffset = 0): AudioEvent[] {
  const spb = 60 / bpm;
  const out: AudioEvent[] = [];
  for (let b = 0; b < bars; b++) for (const p of pattern) out.push({ t: t0 + ((b + barOffset) * beatsPerBar + p) * spb, dur: 0.12, voice, midi, gain: 0.5 });
  return out;
}

export const totalDuration = (ev: AudioEvent[]) => ev.reduce((m, e) => Math.max(m, e.t + e.dur), 0);
