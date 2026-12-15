import type { AudioEvent } from '@/audio/types';
import type { ProgressionCompose, MelodyCompose, Rule } from './types';
import { chordFromNumeral, chordMidi, spellChord, pcOf, keyScale, noteToMidi, KeyDef, chordName, scaleMidi } from '@/music/theory';
import { chordEvents } from './cues';

export function evaluateRules<C>(rules: Rule<C>[], input: C): { score: number; results: { id: string; text: string; ok: boolean }[] } {
  const results = rules.map((r) => ({ id: r.id, text: r.text, ok: safe(() => r.test(input)), w: r.weight ?? 1 }));
  const total = results.reduce((a, b) => a + b.w, 0) || 1;
  const got = results.reduce((a, b) => a + (b.ok ? b.w : 0), 0);
  return { score: Math.round((100 * got) / total), results: results.map(({ id, text, ok }) => ({ id, text, ok })) };
}
const safe = (f: () => boolean) => {
  try {
    return f();
  } catch {
    return false;
  }
};

/** Play each section's chords in order, `bar` seconds per chord. */
export function progressionPlayback(spec: ProgressionCompose, slots: (string | null)[][], bar = 60 / spec.bpm * 4): AudioEvent[] {
  const out: AudioEvent[] = [];
  let t = 0;
  for (const sec of slots) {
    for (const n of sec) {
      if (n) out.push(...chordEvents(chordFromNumeral(spec.key, n), t, bar * 0.96, 52));
      t += bar;
    }
  }
  return out;
}

export const chordLabel = (key: KeyDef, numeral: string) => chordName(chordFromNumeral(key, numeral));

/** Scale-degree indices (0..6) that belong to the chord. */
export function chordDegrees(key: KeyDef, numeral: string): number[] {
  const pcs = spellChord(chordFromNumeral(key, numeral)).map(pcOf);
  return keyScale(key).map((n, i) => (pcs.includes(pcOf(n)) ? i : -1)).filter((i) => i >= 0);
}

export function melodyMidi(spec: MelodyCompose, degree: number, octave = 4): number {
  return scaleMidi(spec.key.tonic, spec.key.mode, octave, 2)[degree] ?? noteToMidi(spec.key.tonic, octave);
}

export function melodyPlayback(spec: MelodyCompose, notes: (number | null)[]): AudioEvent[] {
  const spb = 60 / spec.bpm;
  const stepDur = (4 * spb) / spec.stepsPerBar;
  const out: AudioEvent[] = [];
  spec.chords.forEach((n, i) => out.push(...chordEvents(chordFromNumeral(spec.key, n), i * 4 * spb, 4 * spb * 0.95, 48)));
  let i = 0;
  while (i < notes.length) {
    const d = notes[i];
    if (d === null) { i++; continue; }
    let len = 1;
    while (i + len < notes.length && notes[i + len] === d && (i + len) % spec.stepsPerBar !== 0 && false) len++;
    out.push({ t: i * stepDur, dur: stepDur * 0.9, voice: 'tone', midi: melodyMidi(spec, d, 5), gain: 0.55 });
    i += len;
  }
  return out;
}
