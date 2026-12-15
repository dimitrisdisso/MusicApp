import { makeScore, Score, ScoreNote, keySigFor } from './notation';
import { N, SCALES, pcOf, mod } from './theory';

const NAME_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Compact notation: "A2:1 C3:.5 r:1 @Am E3:2" — names with ♯/#/♭/b, octave, ":beats"; "@X" labels the next note with a chord symbol. */
export function parse(src: string): ScoreNote[] {
  const out: ScoreNote[] = [];
  let chord: string | undefined;
  for (const tok of src.trim().split(/\s+/)) {
    if (tok === '|') continue;
    if (tok.startsWith('@')) { chord = tok.slice(1); continue; }
    const [nm, b] = tok.split(':');
    const beats = parseFloat(b ?? '1');
    if (nm === 'r') { out.push({ midi: null, beats }); continue; }
    const m = /^([A-G])([#♯b♭]?)(-?\d)$/.exec(nm);
    if (!m) throw new Error(`bad token ${tok}`);
    const midi = (parseInt(m[3], 10) + 1) * 12 + NAME_PC[m[1]] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0);
    out.push({ midi, beats, chord });
    chord = undefined;
  }
  return out;
}

const base = { guitar: true } as const;

export const SCORES: Score[] = [
  makeScore({ ...base, id: 'amin-pent', title: 'A Minor Pentatonic', subtitle: 'Box 1 · 5th fret · eighth notes', level: 1, bpm: 84, beatsPerBar: 4, tonicPc: 9, minor: true,
    notes: parse('A2:.5 C3:.5 D3:.5 E3:.5 G3:.5 A3:.5 G3:.5 E3:.5 | D3:.5 C3:.5 A2:1 r:1 A2:1 | A2:.5 C3:.5 D3:.5 E3:.5 G3:.5 A3:.5 C4:.5 A3:.5 | G3:.5 E3:.5 D3:.5 C3:.5 A2:2') }),
  makeScore({ ...base, id: 'c-major', title: 'C Major Scale', subtitle: 'Open position · quarter notes', level: 1, bpm: 72, beatsPerBar: 4, tonicPc: 0, minor: false,
    notes: parse('C3:1 D3:1 E3:1 F3:1 | G3:1 A3:1 B3:1 C4:1 | B3:1 A3:1 G3:1 F3:1 | E3:1 D3:1 C3:2 r:0') .filter((n) => n.beats > 0) }),
  makeScore({ ...base, id: 'first-light', title: 'First Light', subtitle: 'Original melody · G major', level: 1, bpm: 92, beatsPerBar: 4, tonicPc: 7, minor: false,
    notes: parse('@G B3:1 D4:1 G4:1.5 F#4:.5 | @Em E4:1 G4:1 B4:1.5 A4:.5 | @C G4:1 E4:1 C4:2 | @D D4:1 F#4:1 A4:2 | @G B4:1 A4:1 G4:1.5 F#4:.5 | @Em E4:1 G4:1 E4:2 | @C E4:1 D4:1 C4:1 E4:1 | @G G3:4') }),
  makeScore({ ...base, id: 'blues-e', title: 'Slow Blues Riff', subtitle: 'Original riff in E · flat-five colour', level: 2, bpm: 76, beatsPerBar: 4, tonicPc: 4, minor: true, flats: true,
    notes: parse('E2:.5 G2:.5 A2:1 Bb2:.5 A2:.5 G2:1 | E2:.5 G2:.5 A2:1 B2:1 r:1 | D3:.5 B2:.5 A2:1 G2:.5 A2:.5 G2:1 | E2:2 r:1 E2:1') }),
  makeScore({ ...base, id: 'arpeggios', title: 'Fingerstyle Arpeggios', subtitle: 'Am – C – G – Em · eighth-note patterns', level: 2, bpm: 80, beatsPerBar: 4, tonicPc: 4, minor: true,
    notes: parse('@Am A2:.5 E3:.5 A3:.5 C4:.5 A3:.5 E3:.5 A3:.5 E3:.5 | @C C3:.5 G3:.5 C4:.5 E4:.5 C4:.5 G3:.5 C4:.5 G3:.5 | @G G2:.5 D3:.5 G3:.5 B3:.5 G3:.5 D3:.5 G3:.5 D3:.5 | @Em E2:.5 B2:.5 E3:.5 G3:.5 E3:.5 B2:.5 E3:.5 B2:.5') }),
  makeScore({ ...base, id: 'rock-a', title: 'Driving Rock Riff', subtitle: 'Palm-muted eighths in A', level: 2, bpm: 108, beatsPerBar: 4, tonicPc: 9, minor: false,
    notes: parse('A2:.5 A2:.5 A2:.5 C3:.5 A2:.5 A2:.5 D3:.5 A2:.5 | A2:.5 A2:.5 A2:.5 C3:.5 E3:1 D3:.5 C3:.5 | A2:.5 A2:.5 A2:.5 C3:.5 A2:.5 A2:.5 D3:.5 E3:.5 | G3:1 E3:1 A2:2') }),
  makeScore({ ...base, id: 'emin-run', title: 'Sixteenth-note Run', subtitle: 'E minor pentatonic · beamed sixteenths', level: 3, bpm: 72, beatsPerBar: 4, tonicPc: 4, minor: true,
    notes: parse('E3:.25 G3:.25 A3:.25 B3:.25 D4:.25 B3:.25 A3:.25 G3:.25 E3:.25 G3:.25 A3:.25 B3:.25 D4:.25 E4:.25 D4:.25 B3:.25 | A3:.25 B3:.25 D4:.25 E4:.25 G4:.25 E4:.25 D4:.25 B3:.25 A3:.25 G3:.25 E3:.25 G3:.25 A3:.5 E3:.5 | E3:4') }),
  makeScore({ ...base, id: 'waltz-d', title: 'Porch Waltz', subtitle: 'Original · 3/4 in D', level: 2, bpm: 96, beatsPerBar: 3, tonicPc: 2, minor: false,
    notes: parse('@D D3:1 A3:1 F#3:1 | @G G3:1 D4:1 B3:1 | @A A3:1 E4:1 C#4:1 | @D D4:2 A3:1 | @Bm B3:1 F#4:1 D4:1 | @G G3:1 B3:1 D4:1 | @A E4:1 C#4:1 A3:1 | @D D3:3') }),
];

export const scoreById = (id: string) => SCORES.find((s) => s.id === id)!;

// scale → parent major key (pitch-class offset of the scale's tonic above its parent major tonic)
const MODE_OFFSET: Record<string, number> = { major: 0, dorian: 2, phrygian: 4, lydian: 5, mixolydian: 7, minor: 9, locrian: 11, majorPentatonic: 0, minorPentatonic: 9, blues: 9, harmonicMinor: 9, melodicMinor: 9 };

/** Up-and-down score for any scale and key, with a key signature from its parent major. */
export function scaleScore(rootPc: number, scaleKey: string, octave = 3, bpm = 80): Score {
  const semis = SCALES[scaleKey].formula.map(([, s]) => s);
  const base = (octave + 1) * 12 + mod(rootPc, 12);
  const up = [...semis, 12].map((s) => base + s);
  const down = up.slice(0, -1).reverse();
  const midis = [...up, ...down];
  const perBar = 4;
  const notes: ScoreNote[] = midis.map((m) => ({ midi: m, beats: 1 }));
  while (notes.length % perBar) notes.push({ midi: null, beats: 1 });
  const parent = mod(rootPc - (MODE_OFFSET[scaleKey] ?? 0), 12);
  const minorish = ['minor', 'minorPentatonic', 'blues', 'harmonicMinor', 'melodicMinor', 'phrygian', 'locrian', 'dorian'].includes(scaleKey);
  void N; void pcOf; void keySigFor;
  return makeScore({ ...base_, id: `scale-${scaleKey}-${rootPc}`, title: SCALES[scaleKey].name, subtitle: `Root ${['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][mod(rootPc, 12)]} · ascending and descending`, level: 1, bpm, beatsPerBar: perBar,
    tonicPc: mod(rootPc, 12), minor: minorish, keySig: keySigFor(parent, false), flats: scaleKey === 'blues' || (keySigFor(parent, false) < 0), notes });
}
const base_ = { guitar: true } as const;
