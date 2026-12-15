/**
 * Notation model, spelling, tab assignment and layout. The renderer (SVG) lives in the UI layer;
 * everything geometric is computed here so it can be unit-tested.
 */
import { STANDARD_TUNING, N, SCALES, spellScale, noteName, pcOf, LETTERS, mod, Note } from './theory';

export interface ScoreNote {
  /** MIDI pitch (sounding), or null for a rest. */
  midi: number | null;
  beats: number;
  string?: number; // 0 = low E
  fret?: number;
  chord?: string; // label above the bar position
}
export interface Score {
  id: string;
  title: string;
  subtitle: string;
  level: 1 | 2 | 3;
  bpm: number;
  beatsPerBar: number;
  tonicPc: number;
  minor: boolean;
  /** Sharps (+) or flats (−) in the key signature. */
  keySig: number;
  /** Guitar is written an octave above where it sounds. */
  guitar: boolean;
  /** Spell chromatic notes with flats (blues/minor keys). */
  flats?: boolean;
  notes: ScoreNote[];
}

// ---------- spelling ----------
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
export interface Spelled { letter: number; acc: number; octave: number; step: number /* diatonic steps: octave*7+letter */ }

/** Spell a MIDI note in the context of a key (flat or sharp keys prefer their own accidentals). */
export function spell(midi: number, keySig: number, scaleNotes?: Note[], preferFlats = false): Spelled {
  const pc = mod(midi, 12);
  let note: Note | undefined = scaleNotes?.find((n) => pcOf(n) === pc);
  if (!note) {
    const flats = keySig < 0 || preferFlats;
    const table = flats ? ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] : ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    note = N(table[pc]);
  }
  // octave from the letter's natural pc so B♯/C♭ land in the right octave
  const octave = Math.round((midi - LETTER_PC[note.letter] - note.acc) / 12) - 1;
  return { letter: note.letter, acc: note.acc, octave, step: octave * 7 + note.letter };
}
export const spelledName = (s: Spelled) => LETTERS[s.letter] + (s.acc > 0 ? '♯'.repeat(s.acc) : s.acc < 0 ? '♭'.repeat(-s.acc) : '') + s.octave;

/** Accidentals implied by the key signature: letter index → acc. */
export function keyAccidentals(keySig: number): Record<number, number> {
  const sharps = ['F', 'C', 'G', 'D', 'A', 'E', 'B'], flats = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  const out: Record<number, number> = {};
  if (keySig > 0) sharps.slice(0, keySig).forEach((l) => (out[LETTERS.indexOf(l as any)] = 1));
  if (keySig < 0) flats.slice(0, -keySig).forEach((l) => (out[LETTERS.indexOf(l as any)] = -1));
  return out;
}

// ---------- tab assignment ----------
/** Chooses string/fret for each note by minimising hand movement (dynamic programming over all playable positions). */
export function assignTab(midis: (number | null)[], tuning = STANDARD_TUNING, maxFret = 17): ({ string: number; fret: number } | null)[] {
  const cands = midis.map((m) => (m === null ? [] : tuning.map((open, s) => ({ string: s, fret: m - open })).filter((p) => p.fret >= 0 && p.fret <= maxFret)));
  const idx = midis.map((_, i) => i).filter((i) => cands[i].length);
  const best: { cost: number; prev: number }[][] = [];
  idx.forEach((i, k) => {
    best[k] = cands[i].map((p, j) => {
      const base = p.fret * 0.12 + (p.fret > 12 ? 1 : 0);
      if (k === 0) return { cost: base, prev: -1 };
      let bc = Infinity, bp = 0;
      cands[idx[k - 1]].forEach((q, jj) => {
        const move = Math.abs(p.fret - q.fret) * 0.5 + Math.abs(p.string - q.string) * 0.3;
        const c = best[k - 1][jj].cost + move;
        if (c < bc) { bc = c; bp = jj; }
      });
      return { cost: bc + base, prev: bp };
    });
  });
  const out: ({ string: number; fret: number } | null)[] = midis.map(() => null);
  if (!idx.length) return out;
  let j = best[idx.length - 1].reduce((bi, c, i, arr) => (c.cost < arr[bi].cost ? i : bi), 0);
  for (let k = idx.length - 1; k >= 0; k--) { out[idx[k]] = { string: cands[idx[k]][j].string, fret: cands[idx[k]][j].fret }; j = best[k][j].prev; }
  return out;
}

export function makeScore(p: Omit<Score, 'keySig' | 'notes'> & { notes: ScoreNote[]; keySig?: number }): Score {
  const tonic = N(['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][p.tonicPc]);
  const sig = p.keySig ?? keySigFor(p.tonicPc, p.minor);
  void tonic;
  const tabs = assignTab(p.notes.map((n) => n.midi));
  const notes = p.notes.map((n, i) => ({ ...n, string: n.string ?? tabs[i]?.string, fret: n.fret ?? tabs[i]?.fret }));
  return { ...p, keySig: sig, notes };
}

const MAJOR_SIGS: Record<number, number> = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 5: -1, 10: -2, 3: -3, 8: -4, 1: -5 };
export const keySigFor = (tonicPc: number, minor: boolean) => MAJOR_SIGS[mod(tonicPc + (minor ? 3 : 0), 12)];

/** Spelled scale for the score key, used to pick the right accidentals. */
export function scoreScale(s: Score): Note[] | undefined {
  const names = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const sharpKeys = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  try {
    const root = N((s.keySig >= 0 ? sharpKeys : names)[s.tonicPc]);
    // majors on the flat side and minors accordingly
    const key = s.minor ? 'minor' : 'major';
    void SCALES; void noteName;
    return spellScale(s.keySig === 0 || s.keySig > 0 ? root : N(names[s.tonicPc]), key);
  } catch { return undefined; }
}

// ---------- layout ----------
export interface LNote {
  index: number;
  x: number; // centre of the notehead
  measure: number;
  beatStart: number; // beats from the beginning of the piece
  rest: boolean;
  midi: number | null;
  beats: number;
  /** vertical position in staff steps above the bottom line (E4 = 0); lines at 0,2,4,6,8 */
  pos: number;
  acc: number | null; // accidental to print (−1 flat, 0 natural, 1 sharp) or null
  ledgers: number[]; // staff positions of ledger lines needed
  filled: boolean;
  stemUp: boolean;
  hasStem: boolean;
  flags: number;
  dots: number;
  beamGroup: number | null;
  string?: number; fret?: number;
  chord?: string;
}
export interface LMeasure { index: number; x: number; width: number; notes: number[]; }
export interface LSystem { index: number; y: number; measures: LMeasure[]; firstMeasure: number }
export interface Layout { notes: LNote[]; systems: LSystem[]; width: number; height: number; staffGap: number; measureCount: number; beamGroups: { id: number; notes: number[] }[] }

const NATURAL_E4_STEP = 4 * 7 + 2;

/** Note value → drawing properties. `beats` are quarter-note beats. */
export function noteShape(beats: number) {
  const base = beats >= 4 ? 4 : beats >= 3 ? 2 : beats >= 2 ? 2 : beats >= 1.5 ? 1 : beats >= 1 ? 1 : beats >= 0.75 ? 0.5 : beats >= 0.5 ? 0.5 : 0.25;
  const dots = beats === 3 || beats === 1.5 || beats === 0.75 ? 1 : 0;
  return { filled: base <= 1, hasStem: base <= 2, flags: base === 0.5 ? 1 : base === 0.25 ? 2 : 0, dots, whole: base === 4 };
}

export const BEATS_OK = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];

export function layoutScore(score: Score, width: number, o: { systemHeight?: number; clefWidth?: number } = {}): Layout {
  const clefW = o.clefWidth ?? 58;
  const scale = scoreScale(score);
  const acc = keyAccidentals(score.keySig);
  const sysH = o.systemHeight ?? 210;
  const octaveShift = score.guitar ? 12 : 0;
  const ln: LNote[] = [];
  // 1. split into measures
  const measures: { notes: number[]; beats: number }[] = [{ notes: [], beats: 0 }];
  let beatCursor = 0;
  const seen: Record<string, number> = {};
  let measureNo = 0;
  score.notes.forEach((n, i) => {
    let m = measures[measures.length - 1];
    if (m.beats + n.beats > score.beatsPerBar + 1e-9 && m.notes.length) { measures.push({ notes: [], beats: 0 }); m = measures[measures.length - 1]; measureNo++; Object.keys(seen).forEach((k) => delete seen[k]); }
    const rest = n.midi === null;
    const shape = noteShape(n.beats);
    let pos = 4, accShown: number | null = null;
    const ledgers: number[] = [];
    if (!rest) {
      const sp = spell(n.midi! + octaveShift, score.keySig, scale, score.flats);
      pos = sp.step - NATURAL_E4_STEP;
      const keyAcc = acc[sp.letter] ?? 0;
      const key = `${sp.letter}/${sp.octave}`;
      const current = seen[key] ?? keyAcc;
      if (sp.acc !== current) accShown = sp.acc;
      seen[key] = sp.acc;
      for (let p = -2; p >= pos; p -= 2) ledgers.push(p);
      for (let p = 10; p <= pos; p += 2) ledgers.push(p);
    }
    ln.push({
      index: i, x: 0, measure: measureNo, beatStart: beatCursor, rest, midi: n.midi, beats: n.beats, pos, acc: accShown, ledgers,
      filled: shape.filled, stemUp: pos < 4, hasStem: !rest && shape.hasStem, flags: shape.flags, dots: shape.dots, beamGroup: null,
      string: n.string, fret: n.fret, chord: n.chord,
    });
    m.notes.push(i);
    m.beats += n.beats;
    beatCursor += n.beats;
  });
  // 2. beams: runs of ≥2 flagged notes inside the same beat
  const groups: { id: number; notes: number[] }[] = [];
  measures.forEach((m) => {
    let cur: number[] = [];
    const flush = () => { if (cur.length >= 2) { const id = groups.length; groups.push({ id, notes: cur }); cur.forEach((i) => (ln[i].beamGroup = id)); } cur = []; };
    m.notes.forEach((i) => {
      const x = ln[i];
      if (x.flags > 0 && !x.rest) {
        if (cur.length && Math.floor((ln[cur[0]].beatStart - ln[m.notes[0]].beatStart) + 1e-9) !== Math.floor(x.beatStart - ln[m.notes[0]].beatStart + 1e-9)) flush();
        cur.push(i);
      } else flush();
    });
    flush();
  });
  groups.forEach((g) => {
    const avg = g.notes.reduce((a, i) => a + ln[i].pos, 0) / g.notes.length;
    g.notes.forEach((i) => { ln[i].stemUp = avg < 4; });
  });
  // 3. horizontal spacing: width ∝ sqrt(beats) with a minimum so accidentals/dots fit
  const w = (i: number) => 22 + 26 * Math.sqrt(ln[i].beats) + (ln[i].acc !== null ? 10 : 0) + ln[i].dots * 6;
  const mw = measures.map((m) => 16 + m.notes.reduce((a, i) => a + w(i), 0));
  // 4. systems
  const systems: LSystem[] = [];
  const avail = width - clefW - 8;
  let cur: { idx: number }[] = [], used = 0;
  const closeSystem = () => {
    if (!cur.length) return;
    const first = cur[0].idx;
    const total = cur.reduce((a, c) => a + mw[c.idx], 0);
    const stretch = systems.length >= 0 && cur[cur.length - 1].idx !== measures.length - 1 ? avail / total : Math.min(avail / total, 1.35);
    let x = clefW;
    const ms: LMeasure[] = cur.map((c) => {
      const mwid = mw[c.idx] * stretch;
      const me: LMeasure = { index: c.idx, x, width: mwid, notes: measures[c.idx].notes };
      // note x positions inside the measure, proportional to their weights
      const tot = measures[c.idx].notes.reduce((a, i) => a + w(i), 0);
      let nx = x + 12 * stretch;
      measures[c.idx].notes.forEach((i) => { const wi = (w(i) / tot) * (mwid - 16 * stretch); ln[i].x = nx + wi / 2; nx += wi; });
      x += mwid;
      return me;
    });
    systems.push({ index: systems.length, y: systems.length * sysH, measures: ms, firstMeasure: first });
    cur = []; used = 0;
  };
  measures.forEach((_m, idx) => {
    if (used + mw[idx] > avail && cur.length) closeSystem();
    cur.push({ idx }); used += mw[idx];
  });
  closeSystem();
  return { notes: ln, systems, width, height: systems.length * sysH + 10, staffGap: 6, measureCount: measures.length, beamGroups: groups };
}

/** Seconds at which each note starts, from tempo. */
export const noteTimes = (s: Score) => { let t = 0; return s.notes.map((n) => { const x = t; t += (n.beats * 60) / s.bpm; return x; }); };
export const scoreSeconds = (s: Score) => s.notes.reduce((a, n) => a + (n.beats * 60) / s.bpm, 0);
