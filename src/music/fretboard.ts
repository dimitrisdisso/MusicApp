import { STANDARD_TUNING, SCALES, mod } from './theory';

export interface NeckNote { string: number; fret: number; pc: number; degree: number; isRoot: boolean }

export const scalePcs = (rootPc: number, scaleKey: string) => SCALES[scaleKey].formula.map(([, s]) => mod(rootPc + s, 12));

/** Every position of a scale on the neck (frets 0…maxFret) with its degree index. */
export function scaleNotes(rootPc: number, scaleKey: string, maxFret = 15, tuning = STANDARD_TUNING): NeckNote[] {
  const pcs = scalePcs(rootPc, scaleKey);
  const out: NeckNote[] = [];
  tuning.forEach((open, s) => {
    for (let f = 0; f <= maxFret; f++) {
      const pc = mod(open + f, 12);
      const d = pcs.indexOf(pc);
      if (d >= 0) out.push({ string: s, fret: f, pc, degree: d, isRoot: d === 0 });
    }
  });
  return out;
}

export interface Position { name: string; lo: number; hi: number; notes: NeckNote[] }

/**
 * Fingering "boxes": for each scale degree on the low string, the notes inside a 4–5 fret window that starts there
 * (a pentatonic box is 4 frets wide; 7-note scales use 5 so every string carries 2–3 notes).
 */
export function scalePositions(rootPc: number, scaleKey: string, tuning = STANDARD_TUNING): Position[] {
  const pcs = scalePcs(rootPc, scaleKey);
  const n = pcs.length;
  const width = n <= 6 ? 3 : 4;
  const out: Position[] = [];
  const starts = pcs.map((pc) => mod(pc - tuning[0], 12));
  const order = starts.map((f, d) => ({ f, d })).sort((a, b) => a.f - b.f);
  order.forEach(({ f }, i) => {
    const lo = Math.max(0, f - (n > 6 ? 1 : 0));
    const hi = lo + width + (n > 6 ? 1 : 0);
    const notes = scaleNotes(rootPc, scaleKey, hi, tuning).filter((x) => x.fret >= lo && x.fret <= hi);
    out.push({ name: `Position ${i + 1}`, lo, hi, notes });
  });
  return out;
}
