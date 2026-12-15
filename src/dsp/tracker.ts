import type { Frame } from './pipeline';
import { median } from './analysis';
import { midiName } from '@/music/theory';

export type TrackState = 'silent' | 'unclear' | 'locked';

export interface Tracked {
  state: TrackState;
  midi: number | null; // smoothed, fractional
  freq: number | null;
  note: string | null; // e.g. "A3"
  nearest: number | null; // integer midi of the nearest equal-tempered note
  cents: number | null; // deviation from `nearest`, −50…+50
  conf: number; // 0..1
  level: number; // rms
  /** Spread (cents) of the recent smoothed history — a live stability readout. */
  wobble: number;
}

/**
 * Turns raw per-frame pitch estimates into a stable live reading:
 *  - median smoothing over a short history (rejects single-frame glitches),
 *  - octave/large-jump rejection: a jump of > 5 semitones must persist for 3 frames to be believed,
 *  - short dropouts are bridged, long ones reset (so a new note is never blended with the last one),
 *  - confidence combines periodicity (clarity), agreement and level.
 */
export class PitchTracker {
  private hist: number[] = [];
  private conf: number[] = [];
  private pending: number[] = [];
  private misses = 0;
  private last: Tracked | null = null;
  constructor(private o: { history?: number; hold?: number; jump?: number } = {}) {}

  reset() { this.hist = []; this.conf = []; this.pending = []; this.misses = 0; this.last = null; }

  update(f: Frame): Tracked {
    const H = this.o.history ?? 5;
    const hold = this.o.hold ?? 3;
    const jump = this.o.jump ?? 5;
    if (f.midi === null) {
      this.misses++;
      this.pending = [];
      if (this.misses <= hold && this.last && this.last.state === 'locked') return { ...this.last, level: f.rms, conf: this.last.conf * 0.8 };
      this.hist = []; this.conf = [];
      const state: TrackState = f.rms > 0.0025 ? 'unclear' : 'silent';
      this.last = { state, midi: null, freq: null, note: null, nearest: null, cents: null, conf: 0, level: f.rms, wobble: 0 };
      return this.last;
    }
    this.misses = 0;
    const m = f.midi;
    if (this.hist.length) {
      const ref = median(this.hist);
      if (Math.abs(m - ref) > jump) {
        // candidate jump: only accept when 3 consecutive frames agree with each other
        if (this.pending.length && Math.abs(m - median(this.pending)) < 1) this.pending.push(m); else this.pending = [m];
        if (this.pending.length < 3) {
          if (this.last) return { ...this.last, level: f.rms, conf: this.last.conf * 0.7 };
        } else { this.hist = []; this.conf = []; }
      } else this.pending = [];
    }
    this.hist.push(m); this.conf.push(f.conf ?? f.clarity);
    if (this.hist.length > H) { this.hist.shift(); this.conf.shift(); }
    const sm = median(this.hist);
    const nearest = Math.round(sm);
    const spread = this.hist.length > 1 ? (Math.max(...this.hist) - Math.min(...this.hist)) * 100 : 0;
    const agree = Math.max(0, 1 - spread / 120);
    const conf = Math.min(1, (this.conf.reduce((a, b) => a + b, 0) / this.conf.length) * (0.55 + 0.45 * agree) * Math.min(1, this.hist.length / 3));
    this.last = {
      state: 'locked', midi: sm, freq: f.freq, note: midiName(nearest), nearest, cents: (sm - nearest) * 100, conf, level: f.rms, wobble: spread,
    };
    return this.last;
  }
}
