/**
 * Chord library: every root × every chord type, with playable guitar voicings found by a constrained
 * search (not a lookup table), so the diagrams are right for all 12 roots and every voicing is verified
 * to contain the chord's required tones and nothing else.
 */
import { STANDARD_TUNING, mod } from './theory';

export interface LibChord {
  key: string;
  name: string;
  symbol: string;
  category: 'Triads' | 'Suspended' | 'Sevenths' | 'Extended' | 'Altered';
  semis: number[]; // from root
  /** tones that must be sounded (semitones from root). The rest may be omitted. */
  required: number[];
}

const L = (key: string, name: string, symbol: string, category: LibChord['category'], semis: number[], required?: number[]): LibChord => ({ key, name, symbol, category, semis, required: required ?? semis });

export const LIB_CHORDS: LibChord[] = [
  L('maj', 'Major', '', 'Triads', [0, 4, 7]),
  L('min', 'Minor', 'm', 'Triads', [0, 3, 7]),
  L('dim', 'Diminished', 'dim', 'Triads', [0, 3, 6]),
  L('aug', 'Augmented', 'aug', 'Triads', [0, 4, 8]),
  L('sus2', 'Suspended 2nd', 'sus2', 'Suspended', [0, 2, 7]),
  L('sus4', 'Suspended 4th', 'sus4', 'Suspended', [0, 5, 7]),
  L('7sus4', 'Dominant 7 sus4', '7sus4', 'Suspended', [0, 5, 7, 10], [0, 5, 10]),
  L('6', 'Major 6th', '6', 'Sevenths', [0, 4, 7, 9], [0, 4, 9]),
  L('m6', 'Minor 6th', 'm6', 'Sevenths', [0, 3, 7, 9], [0, 3, 9]),
  L('maj7', 'Major 7th', 'maj7', 'Sevenths', [0, 4, 7, 11], [0, 4, 11]),
  L('dom7', 'Dominant 7th', '7', 'Sevenths', [0, 4, 7, 10], [0, 4, 10]),
  L('min7', 'Minor 7th', 'm7', 'Sevenths', [0, 3, 7, 10], [0, 3, 10]),
  L('m7b5', 'Half-diminished', 'm7♭5', 'Sevenths', [0, 3, 6, 10]),
  L('dim7', 'Diminished 7th', 'dim7', 'Sevenths', [0, 3, 6, 9]),
  L('mMaj7', 'Minor-major 7th', 'm(maj7)', 'Sevenths', [0, 3, 7, 11], [0, 3, 11]),
  L('add9', 'Add 9', 'add9', 'Extended', [0, 4, 7, 14], [0, 4, 14]),
  L('madd9', 'Minor add 9', 'madd9', 'Extended', [0, 3, 7, 14], [0, 3, 14]),
  L('maj9', 'Major 9th', 'maj9', 'Extended', [0, 4, 7, 11, 14], [0, 4, 11, 14]),
  L('dom9', 'Dominant 9th', '9', 'Extended', [0, 4, 7, 10, 14], [0, 4, 10, 14]),
  L('min9', 'Minor 9th', 'm9', 'Extended', [0, 3, 7, 10, 14], [0, 3, 10, 14]),
  L('dom11', 'Dominant 11th', '11', 'Extended', [0, 4, 7, 10, 14, 17], [0, 10, 14, 17]),
  L('min11', 'Minor 11th', 'm11', 'Extended', [0, 3, 7, 10, 14, 17], [0, 3, 10, 17]),
  L('dom13', 'Dominant 13th', '13', 'Extended', [0, 4, 7, 10, 14, 21], [0, 4, 10, 21]),
  L('dom7b9', 'Dominant 7♭9', '7♭9', 'Altered', [0, 4, 7, 10, 13], [0, 4, 10, 13]),
  L('dom7s9', 'Dominant 7♯9', '7♯9', 'Altered', [0, 4, 7, 10, 15], [0, 4, 10, 15]),
  L('dom7s5', 'Dominant 7♯5', '7♯5', 'Altered', [0, 4, 8, 10], [0, 4, 8, 10]),
  L('dom7b5', 'Dominant 7♭5', '7♭5', 'Altered', [0, 4, 6, 10], [0, 4, 6, 10]),
];
export const libChord = (key: string) => LIB_CHORDS.find((c) => c.key === key)!;

const FLAT_ROOTS = [false, true, false, true, false, true, false, false, true, false, true, false]; // prefer flats for these pcs
export const ROOT_NAMES = (pc: number) => ['C', FLAT_ROOTS[1] ? 'D♭' : 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][mod(pc, 12)];
export const chordLabel = (rootPc: number, key: string) => ROOT_NAMES(rootPc) + libChord(key).symbol;

export interface Voicing {
  frets: (number | 'x')[]; // low E … high e
  fingers: number[]; // 0 = open/muted, 1-4 = finger
  /** First fret shown in the diagram (1 = nut). */
  baseFret: number;
  barre: { fret: number; from: number; to: number } | null;
  midi: number[]; // sounded pitches, low → high
  cost: number;
}

const POS_TOL = 4; // fret span

/** Searches playable voicings; returns up to `max`, best (easiest) first. */
export function voicings(rootPc: number, key: string, max = 4, tuning = STANDARD_TUNING): Voicing[] {
  const c = libChord(key);
  const pcs = new Set(c.semis.map((s) => mod(rootPc + s, 12)));
  const need = new Set(c.required.map((s) => mod(rootPc + s, 12)));
  const found: Voicing[] = [];
  const n = tuning.length;

  for (let lo = 0; lo <= 12; lo++) {
    const hi = lo === 0 ? POS_TOL : lo + POS_TOL - 1;
    const frets: (number | 'x')[] = Array(n).fill('x');
    const dfs = (s: number) => {
      if (s === n) { consider(frets.slice()); return; }
      const opts: (number | 'x')[] = [];
      // mutes are only allowed at the ends (a muted inner string is awkward and rarely intended)
      opts.push('x');
      if (lo <= 1) opts.push(0);
      for (let f = Math.max(1, lo); f <= hi; f++) opts.push(f);
      for (const f of opts) {
        if (f !== 'x') {
          const pc = mod(tuning[s] + f, 12);
          if (!pcs.has(pc)) continue;
        }
        frets[s] = f;
        dfs(s + 1);
      }
    };
    const consider = (fr: (number | 'x')[]) => {
      const sounded = fr.map((f, s) => (f === 'x' ? -1 : s)).filter((s) => s >= 0);
      if (sounded.length < (c.semis.length >= 4 ? 4 : 3)) return;
      const first = sounded[0], last = sounded[sounded.length - 1];
      for (let s = first; s <= last; s++) if (fr[s] === 'x') return; // no inner mutes
      const midi = sounded.map((s) => tuning[s] + (fr[s] as number));
      if (mod(midi[0], 12) !== rootPc) return; // root in the bass
      const got = new Set(midi.map((m) => mod(m, 12)));
      for (const p of need) if (!got.has(p)) return;
      // fingering
      const fretted = sounded.filter((s) => (fr[s] as number) > 0);
      if (!fretted.length && !midi.length) return;
      const minF = Math.min(...fretted.map((s) => fr[s] as number));
      let barre: Voicing['barre'] = null;
      const atMin = fretted.filter((s) => fr[s] === minF);
      // Only barre when it is needed (more than 4 fretted notes) and physically possible
      // (no open string under the barre, every string between its ends at or above the barre fret).
      if (fretted.length > 4 && atMin.length >= 2) {
        const b0 = atMin[0], b1 = atMin[atMin.length - 1];
        let ok = true;
        for (let s = b0; s <= b1; s++) if (fr[s] !== 'x' && (fr[s] as number) < minF) ok = false;
        if (ok) barre = { fret: minF, from: b0, to: b1 };
      }
      const rest = fretted.filter((s) => !(barre && fr[s] === minF && s >= barre.from && s <= barre.to));
      const fingerCount = (barre ? 1 : 0) + rest.length;
      if (fingerCount > 4) return;
      const fingers = Array(n).fill(0);
      let next = barre ? 2 : 1;
      if (barre) for (let s = barre.from; s <= barre.to; s++) if (fr[s] === minF) fingers[s] = 1;
      rest.slice().sort((a, b) => (fr[a] as number) - (fr[b] as number) || a - b).forEach((s) => (fingers[s] = Math.min(4, next++)));
      const maxF = Math.max(0, ...fretted.map((s) => fr[s] as number));
      const mutes = n - sounded.length;
      const opens = sounded.filter((s) => fr[s] === 0).length;
      const cost = maxF * 0.35 + fingerCount * 0.9 + mutes * 0.9 + (barre ? 1.6 : 0) - opens * 0.45 + (maxF - minF > 2 ? 0.8 : 0) + (got.size < pcs.size ? 0.4 : 0);
      const baseFret = maxF <= 4 ? 1 : minF;
      found.push({ frets: fr, fingers, baseFret, barre, midi, cost });
    };
    dfs(0);
  }
  // unique + sorted; avoid near-duplicates differing only by a doubled open string
  found.sort((a, b) => a.cost - b.cost);
  const out: Voicing[] = [];
  const seen = new Set<string>();
  for (const v of found) {
    const k = v.frets.join(',');
    if (seen.has(k)) continue;
    // keep voicings in distinct neck regions
    if (out.some((o) => Math.abs(o.baseFret - v.baseFret) < 2 && o.frets.filter((f, i) => f === v.frets[i]).length >= 5)) continue;
    seen.add(k);
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}
