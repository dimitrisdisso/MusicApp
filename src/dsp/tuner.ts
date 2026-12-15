import type { Frame } from './pipeline';
import { PitchTracker, Tracked } from './tracker';
import { midiName } from '@/music/theory';

export interface Tuning {
  id: string;
  name: string;
  /** MIDI notes, low string → high string. */
  strings: number[];
}

export const TUNINGS: Tuning[] = [
  { id: 'standard', name: 'Standard', strings: [40, 45, 50, 55, 59, 64] },
  { id: 'dropD', name: 'Drop D', strings: [38, 45, 50, 55, 59, 64] },
  { id: 'halfDown', name: 'Half step down', strings: [39, 44, 49, 54, 58, 63] },
  { id: 'fullDown', name: 'Whole step down', strings: [38, 43, 48, 53, 57, 62] },
  { id: 'dadgad', name: 'DADGAD', strings: [38, 45, 50, 55, 57, 62] },
  { id: 'openG', name: 'Open G', strings: [38, 43, 50, 55, 59, 62] },
  { id: 'openD', name: 'Open D', strings: [38, 45, 50, 54, 57, 62] },
  { id: 'dropC', name: 'Drop C', strings: [36, 43, 48, 53, 57, 62] },
];

export const tuningById = (id: string) => TUNINGS.find((t) => t.id === id) ?? TUNINGS[0];
export const stringLabels = (t: Tuning) => t.strings.map((m) => midiName(m, false));

export interface StringMatch { index: number; cents: number; target: number }

/** Closest open string to a (fractional) MIDI pitch; null when the pitch is more than `reach` cents from every string. */
export function nearestString(midi: number, tuning: Tuning, reach = 350, prefer?: number): StringMatch | null {
  let best: StringMatch | null = null;
  tuning.strings.forEach((t, i) => {
    const cents = (midi - t) * 100;
    // slight stickiness for the string we were already on, so the needle doesn't flip between neighbours
    const bias = i === prefer ? 0.8 : 1;
    if (Math.abs(cents) <= reach && (!best || Math.abs(cents) * bias < Math.abs(best.cents) * (best.index === prefer ? 0.8 : 1))) best = { index: i, cents, target: t };
  });
  return best;
}

export type TunerStatus = 'idle' | 'listening' | 'unsure' | 'flat' | 'sharp' | 'inTune';

export interface TunerReading {
  status: TunerStatus;
  mode: 'string' | 'chromatic';
  string: number | null; // index within tuning (string mode)
  note: string | null; // note name of the target
  cents: number | null; // signed distance to target (−=flat)
  freq: number | null;
  conf: number;
  level: number;
  /** True once the string has stayed in tune for `holdMs`. */
  locked: boolean;
  message: string;
}

export interface TunerOptions {
  tuning: Tuning;
  mode: 'string' | 'chromatic';
  /** ± cents that counts as in tune. */
  tolerance?: number;
  /** Minimum tracker confidence to show a number. */
  minConf?: number;
  holdMs?: number;
}

/**
 * Real-time tuner state machine on top of PitchTracker. It refuses to show a number unless the
 * tracker is confident (the status becomes "unsure" instead) and smooths cents with a slow EMA
 * that resets whenever the note changes.
 */
export class Tuner {
  private tr = new PitchTracker({ history: 5, hold: 4 });
  private ema: number | null = null;
  private lastTarget: number | null = null;
  private inTuneSince: number | null = null;
  private lastString: number | undefined;
  constructor(public o: TunerOptions) {}

  reset() { this.tr.reset(); this.ema = null; this.lastTarget = null; this.inTuneSince = null; }

  update(f: Frame): TunerReading {
    const tol = this.o.tolerance ?? 4;
    const minConf = this.o.minConf ?? 0.5;
    const t: Tracked = this.tr.update(f);
    const base: TunerReading = { status: 'idle', mode: this.o.mode, string: null, note: null, cents: null, freq: null, conf: t.conf, level: t.level, locked: false, message: 'Pluck a string' };
    if (t.state === 'silent') { this.ema = null; this.inTuneSince = null; return base; }
    if (t.state === 'unclear' || t.midi === null) {
      this.inTuneSince = null;
      return { ...base, status: 'listening', message: 'Listening…' };
    }
    if (t.conf < minConf) { this.inTuneSince = null; return { ...base, status: 'unsure', message: 'Not sure — let the note ring and mute other strings' }; }

    let target: number, idx: number | null = null;
    if (this.o.mode === 'string') {
      const m = nearestString(t.midi, this.o.tuning, 350, this.lastString);
      if (!m) { this.inTuneSince = null; return { ...base, status: 'unsure', freq: t.freq, message: 'That doesn’t match any string of this tuning' }; }
      target = m.target; idx = m.index; this.lastString = idx;
    } else target = t.nearest!;

    const cents = (t.midi - target) * 100;
    if (this.lastTarget !== target) { this.ema = null; this.inTuneSince = null; this.lastTarget = target; }
    this.ema = this.ema === null ? cents : this.ema + 0.35 * (cents - this.ema);
    const c = this.ema;
    const inTune = Math.abs(c) <= tol;
    if (inTune) { if (this.inTuneSince === null) this.inTuneSince = f.t; } else this.inTuneSince = null;
    const locked = this.inTuneSince !== null && f.t - this.inTuneSince >= (this.o.holdMs ?? 350);
    const status: TunerStatus = inTune ? 'inTune' : c < 0 ? 'flat' : 'sharp';
    return {
      status, mode: this.o.mode, string: idx, note: midiName(target, true), cents: c, freq: t.freq, conf: t.conf, level: t.level, locked,
      message: inTune ? (locked ? 'In tune' : 'Almost…') : c < 0 ? 'Tune up' : 'Tune down',
    };
  }
}
