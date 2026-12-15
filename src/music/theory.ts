/**
 * Music theory engine. Notes are *spelled* (letter + accidental), so F# major
 * contains E# rather than F, and Db major contains Gb rather than F#.
 * All lookups are table driven and pure.
 */

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];

export interface Note {
  letter: number; // 0..6 => C..B
  acc: number; // -2..2
}

export const mod = (n: number, m: number) => ((n % m) + m) % m;

export const pcOf = (n: Note) => mod(LETTER_PC[n.letter] + n.acc, 12);

export function accSymbol(acc: number): string {
  return acc === 0 ? '' : acc > 0 ? (acc === 1 ? '♯' : '𝄪') : acc === -1 ? '♭' : '♭♭';
}

export const noteName = (n: Note) => LETTERS[n.letter] + accSymbol(n.acc);

/** Parse 'F#', 'Bb', 'C' (ASCII) into a spelled Note. */
export function N(name: string): Note {
  const letter = LETTERS.indexOf(name[0].toUpperCase() as (typeof LETTERS)[number]);
  if (letter < 0) throw new Error(`bad note ${name}`);
  let acc = 0;
  for (const ch of name.slice(1)) acc += ch === '#' || ch === '♯' ? 1 : ch === 'b' || ch === '♭' ? -1 : 0;
  return { letter, acc };
}

export interface Interval {
  deg: number; // generic size: 1=unison, 2=second ...
  semis: number;
  name: string;
  short: string;
}
const I = (deg: number, semis: number, name: string, short: string): Interval => ({ deg, semis, name, short });

export const INTERVALS: Interval[] = [
  I(1, 0, 'Unison', 'P1'),
  I(2, 1, 'Minor 2nd', 'm2'),
  I(2, 2, 'Major 2nd', 'M2'),
  I(3, 3, 'Minor 3rd', 'm3'),
  I(3, 4, 'Major 3rd', 'M3'),
  I(4, 5, 'Perfect 4th', 'P4'),
  I(4, 6, 'Tritone', 'TT'),
  I(5, 7, 'Perfect 5th', 'P5'),
  I(6, 8, 'Minor 6th', 'm6'),
  I(6, 9, 'Major 6th', 'M6'),
  I(7, 10, 'Minor 7th', 'm7'),
  I(7, 11, 'Major 7th', 'M7'),
  I(8, 12, 'Octave', 'P8'),
];
export const intervalBySemis = (s: number) => INTERVALS.find((i) => i.semis === s)!;
export const intervalByShort = (s: string) => INTERVALS.find((i) => i.short === s)!;

/** Transpose a spelled note up by a generic size + semitone count. */
export function transpose(n: Note, deg: number, semis: number): Note {
  const letter = mod(n.letter + deg - 1, 7);
  const target = mod(pcOf(n) + semis, 12);
  let acc = mod(target - LETTER_PC[letter] + 6, 12) - 6; // -6..5
  if (acc > 2 || acc < -2) acc = 0;
  return { letter, acc };
}

// ---------- Scales ----------

export type Formula = ReadonlyArray<readonly [number, number]>; // [generic degree, semitones from root]
const H = (...semis: number[]): Formula => semis.map((s, i) => [i + 1, s] as const);

export const SCALES: Record<string, { name: string; formula: Formula; kind: 'heptatonic' | 'other' }> = {
  major: { name: 'Major (Ionian)', formula: H(0, 2, 4, 5, 7, 9, 11), kind: 'heptatonic' },
  dorian: { name: 'Dorian', formula: H(0, 2, 3, 5, 7, 9, 10), kind: 'heptatonic' },
  phrygian: { name: 'Phrygian', formula: H(0, 1, 3, 5, 7, 8, 10), kind: 'heptatonic' },
  lydian: { name: 'Lydian', formula: H(0, 2, 4, 6, 7, 9, 11), kind: 'heptatonic' },
  mixolydian: { name: 'Mixolydian', formula: H(0, 2, 4, 5, 7, 9, 10), kind: 'heptatonic' },
  minor: { name: 'Natural Minor (Aeolian)', formula: H(0, 2, 3, 5, 7, 8, 10), kind: 'heptatonic' },
  locrian: { name: 'Locrian', formula: H(0, 1, 3, 5, 6, 8, 10), kind: 'heptatonic' },
  harmonicMinor: { name: 'Harmonic Minor', formula: H(0, 2, 3, 5, 7, 8, 11), kind: 'heptatonic' },
  melodicMinor: { name: 'Melodic Minor (asc.)', formula: H(0, 2, 3, 5, 7, 9, 11), kind: 'heptatonic' },
  majorPentatonic: { name: 'Major Pentatonic', formula: [[1, 0], [2, 2], [3, 4], [5, 7], [6, 9]], kind: 'other' },
  minorPentatonic: { name: 'Minor Pentatonic', formula: [[1, 0], [3, 3], [4, 5], [5, 7], [7, 10]], kind: 'other' },
  blues: { name: 'Blues', formula: [[1, 0], [3, 3], [4, 5], [5, 6], [5, 7], [7, 10]], kind: 'other' },
};

export const MODE_KEYS = ['major', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'minor', 'locrian'] as const;

export function spellScale(root: Note, scaleKey: string): Note[] {
  return SCALES[scaleKey].formula.map(([d, s]) => transpose(root, d, s));
}

// ---------- Chords ----------

export interface ChordType {
  key: string;
  name: string;
  symbol: string; // suffix after the root name
  formula: Formula;
}
const CT = (key: string, name: string, symbol: string, formula: Formula): ChordType => ({ key, name, symbol, formula });

export const CHORD_TYPES: Record<string, ChordType> = {
  maj: CT('maj', 'Major', '', [[1, 0], [3, 4], [5, 7]]),
  min: CT('min', 'Minor', 'm', [[1, 0], [3, 3], [5, 7]]),
  dim: CT('dim', 'Diminished', '°', [[1, 0], [3, 3], [5, 6]]),
  aug: CT('aug', 'Augmented', '+', [[1, 0], [3, 4], [5, 8]]),
  sus2: CT('sus2', 'Suspended 2nd', 'sus2', [[1, 0], [2, 2], [5, 7]]),
  sus4: CT('sus4', 'Suspended 4th', 'sus4', [[1, 0], [4, 5], [5, 7]]),
  maj7: CT('maj7', 'Major 7th', 'maj7', [[1, 0], [3, 4], [5, 7], [7, 11]]),
  dom7: CT('dom7', 'Dominant 7th', '7', [[1, 0], [3, 4], [5, 7], [7, 10]]),
  min7: CT('min7', 'Minor 7th', 'm7', [[1, 0], [3, 3], [5, 7], [7, 10]]),
  m7b5: CT('m7b5', 'Half-diminished 7th', 'm7♭5', [[1, 0], [3, 3], [5, 6], [7, 10]]),
  dim7: CT('dim7', 'Diminished 7th', '°7', [[1, 0], [3, 3], [5, 6], [7, 9]]),
  mMaj7: CT('mMaj7', 'Minor-major 7th', 'm(maj7)', [[1, 0], [3, 3], [5, 7], [7, 11]]),
  add9: CT('add9', 'Add 9', 'add9', [[1, 0], [3, 4], [5, 7], [9, 14]]),
};

export interface Chord {
  root: Note;
  type: string;
}
export const spellChord = (c: Chord): Note[] => CHORD_TYPES[c.type].formula.map(([d, s]) => transpose(c.root, d, s));
export const chordName = (c: Chord) => noteName(c.root) + CHORD_TYPES[c.type].symbol;
export const chordSemis = (type: string) => CHORD_TYPES[type].formula.map(([, s]) => s);

/** Identify a chord type from a set of semitone offsets above the root. */
export function identifyChord(semis: number[]): string | null {
  const key = semis.slice().sort((a, b) => a - b).join(',');
  for (const t of Object.values(CHORD_TYPES)) if (t.formula.map(([, s]) => s).join(',') === key) return t.key;
  return null;
}

// ---------- Keys, circle of fifths ----------

const FIFTHS_POS = [0, 2, 4, -1, 1, 3, 5]; // C D E F G A B => position on the line of fifths
/** Number of sharps (+) or flats (-) in the major key with this tonic. */
export const majorKeySignature = (tonic: Note) => FIFTHS_POS[tonic.letter] + 7 * tonic.acc;
export const minorKeySignature = (tonic: Note) => majorKeySignature(tonic) - 3;

export const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
export const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

/** Major tonic on the line of fifths at a given signature (-7..+7). */
export function majorTonicForSignature(sig: number): Note {
  const pos = mod(sig + 1, 7) - 1; // -1..5
  const letter = FIFTHS_POS.indexOf(pos);
  const acc = (sig - pos) / 7;
  return { letter, acc };
}

export const CIRCLE_MAJOR = [0, 1, 2, 3, 4, 5, 6, -5, -4, -3, -2, -1].map((s) => majorTonicForSignature(s));
export const relativeMinor = (maj: Note) => transpose(maj, 6, 9);
export const relativeMajor = (min: Note) => transpose(min, 3, 3);
export const signatureLabel = (sig: number) => (sig === 0 ? 'no ♯ or ♭' : sig > 0 ? `${sig} ♯` : `${-sig} ♭`);

// ---------- Diatonic harmony ----------

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

export interface KeyDef {
  tonic: Note;
  mode: 'major' | 'minor';
}
export const keyName = (k: KeyDef) => `${noteName(k.tonic)} ${k.mode}`;
export const keyScale = (k: KeyDef) => spellScale(k.tonic, k.mode);

/** Stack thirds on each degree: triads (3) or sevenths (4). */
export function diatonicChords(k: KeyDef, size: 3 | 4 = 3): (Chord & { numeral: string })[] {
  const sc = keyScale(k);
  return sc.map((root, i) => {
    const notes = [0, 2, 4, 6].slice(0, size).map((o) => sc[(i + o) % 7]);
    const semis = notes.map((n) => mod(pcOf(n) - pcOf(root), 12));
    const type = identifyChord(semis) ?? 'maj';
    return { root, type, numeral: numeralFor(i, type) };
  });
}

export function numeralFor(degIdx: number, type: string, accPrefix = ''): string {
  const base = ROMAN[degIdx];
  const minorish = ['min', 'dim', 'min7', 'm7b5', 'dim7', 'mMaj7'].includes(type);
  const r = minorish ? base.toLowerCase() : base;
  const suffix: Record<string, string> = {
    maj: '', min: '', dim: '°', aug: '+', maj7: 'maj7', dom7: '7', min7: '7', m7b5: 'ø7', dim7: '°7', mMaj7: 'maj7', sus2: 'sus2', sus4: 'sus4', add9: 'add9',
  };
  return accPrefix + r + (suffix[type] ?? '');
}

/** Chord on a roman numeral in a key. Supports 'bVII', 'V7', 'ii7', 'vi', 'IVmaj7', 'vii°'. */
export function chordFromNumeral(k: KeyDef, numeral: string): Chord {
  // secondary function, e.g. 'V7/V' = dominant seventh of the V chord's key
  const slash = numeral.indexOf('/');
  if (slash > 0) {
    const target = chordFromNumeral(k, numeral.slice(slash + 1));
    return chordFromNumeral({ tonic: target.root, mode: 'major' }, numeral.slice(0, slash));
  }
  const m = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(numeral);
  if (!m) throw new Error(`bad numeral ${numeral}`);
  const [, accP, rn, suf] = m;
  const idx = ROMAN.indexOf(rn.toUpperCase());
  const sc = keyScale(k);
  let root = sc[idx];
  if (accP) root = { letter: root.letter, acc: root.acc + (accP === 'b' ? -1 : 1) };
  const lower = rn === rn.toLowerCase();
  let type: string;
  if (suf === '°' ) type = 'dim';
  else if (suf === '°7') type = 'dim7';
  else if (suf === 'ø7') type = 'm7b5';
  else if (suf === 'maj7') type = lower ? 'mMaj7' : 'maj7';
  else if (suf === '7') type = lower ? 'min7' : 'dom7';
  else if (suf === 'sus4') type = 'sus4';
  else if (suf === 'sus2') type = 'sus2';
  else if (suf === 'add9') type = 'add9';
  else if (suf === '+') type = 'aug';
  else type = lower ? 'min' : 'maj';
  return { root, type };
}

// ---------- MIDI / frequency ----------

export const midiToFreq = (m: number, a4 = 440) => a4 * Math.pow(2, (m - 69) / 12);
export const freqToMidi = (f: number, a4 = 440) => 69 + 12 * Math.log2(f / a4);

const NAMES_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const midiName = (m: number, withOctave = true) => {
  const r = Math.round(m);
  return NAMES_SHARP[mod(r, 12)] + (withOctave ? String(Math.floor(r / 12) - 1) : '');
};
export const pcName = (pc: number) => NAMES_SHARP[mod(pc, 12)];
export const isBlack = (m: number) => [1, 3, 6, 8, 10].includes(mod(m, 12));

/** MIDI number for a spelled note in a given scientific octave (C4 = 60). */
export const noteToMidi = (n: Note, octave: number) => (octave + 1) * 12 + LETTER_PC[n.letter] + n.acc;

/** Close-position voicing, root placed in [lowMidi, lowMidi+12). */
export function chordMidi(c: Chord, lowMidi = 48): number[] {
  const rootPc = pcOf(c.root);
  const root = lowMidi + mod(rootPc - lowMidi, 12);
  return chordSemis(c.type).map((s) => root + s);
}

export function scaleMidi(root: Note, scaleKey: string, octave: number, octaves = 1): number[] {
  const base = noteToMidi(root, octave);
  const semis = SCALES[scaleKey].formula.map(([, s]) => s);
  const out: number[] = [];
  for (let o = 0; o < octaves; o++) semis.forEach((s) => out.push(base + s + 12 * o));
  out.push(base + 12 * octaves);
  return out;
}

// ---------- Guitar ----------
export const STANDARD_TUNING = [40, 45, 50, 55, 59, 64]; // E2 A2 D3 G3 B3 E4 (low -> high)
export const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
export const fretMidi = (string: number, fret: number) => STANDARD_TUNING[string] + fret;

/** Lowest-position fret candidates for a midi note, preferring frets 0..12. */
export function fretPositions(midi: number, maxFret = 15): { string: number; fret: number }[] {
  const out: { string: number; fret: number }[] = [];
  STANDARD_TUNING.forEach((open, s) => {
    const f = midi - open;
    if (f >= 0 && f <= maxFret) out.push({ string: s, fret: f });
  });
  return out;
}

export const OPEN_CHORD_SHAPES: Record<string, { frets: (number | 'x')[]; name: string }> = {
  C: { name: 'C', frets: ['x', 3, 2, 0, 1, 0] },
  A: { name: 'A', frets: ['x', 0, 2, 2, 2, 0] },
  G: { name: 'G', frets: [3, 2, 0, 0, 0, 3] },
  E: { name: 'E', frets: [0, 2, 2, 1, 0, 0] },
  D: { name: 'D', frets: ['x', 'x', 0, 2, 3, 2] },
  Am: { name: 'Am', frets: ['x', 0, 2, 2, 1, 0] },
  Em: { name: 'Em', frets: [0, 2, 2, 0, 0, 0] },
  Dm: { name: 'Dm', frets: ['x', 'x', 0, 2, 3, 1] },
  E7: { name: 'E7', frets: [0, 2, 0, 1, 0, 0] },
  A7: { name: 'A7', frets: ['x', 0, 2, 0, 2, 0] },
  D7: { name: 'D7', frets: ['x', 'x', 0, 2, 1, 2] },
  G7: { name: 'G7', frets: [3, 2, 0, 0, 0, 1] },
  Cmaj7: { name: 'Cmaj7', frets: ['x', 3, 2, 0, 0, 0] },
  Fmaj7: { name: 'Fmaj7', frets: ['x', 'x', 3, 2, 1, 0] },
};
export const shapeMidi = (frets: (number | 'x')[]) =>
  frets.map((f, s) => (f === 'x' ? null : fretMidi(s, f))).filter((x): x is number => x !== null);
