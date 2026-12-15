import { detectPitchFast, rms } from './pitch';
import { chroma } from './fft';
import { OnsetDetector } from './onset';

export type FrameState = 'silent' | 'unclear' | 'pitched';

/** One analysis frame. `t` is ms since the mic stream started (capture time of the frame's last sample). */
export interface Frame {
  t: number;
  rms: number;
  freq: number | null;
  midi: number | null; // fractional
  clarity: number;
  /** 0..1 confidence in `midi` (periodicity × level margin). 0 when there is no pitch. */
  conf?: number;
  /** silent: below the noise gate · unclear: signal present but no trustworthy pitch · pitched */
  state?: FrameState;
  /** Running estimate of the room's noise floor (rms). */
  noise?: number;
  chroma?: Float32Array;
  /** The raw analysis window, only when `keepWindow` is set (used by polyphonic analysis). */
  window?: Float32Array;
}

export interface PipelineOptions {
  window?: number; // pitch window, samples (power of two when chroma/polyphonic is on)
  hop?: number;
  chroma?: boolean;
  minHz?: number;
  maxHz?: number;
  /** Floor for the signal gate (rms). The live gate adapts upward to the measured noise floor. */
  gate?: number;
  a4?: number;
  /** Minimum YIN clarity to accept a pitch. */
  minClarity?: number;
  /** Decimation factor of the coarse pitch search (1 = off). */
  decimate?: number;
  keepWindow?: boolean;
  onsetFloor?: number;
}

/**
 * Platform-independent mic analysis. Engines push raw PCM chunks of any size;
 * the pipeline emits pitch/level frames at a fixed hop and onset events with
 * ~3 ms resolution.
 *
 * Efficiency: circular buffer (no per-sample shifting), pitch search only runs when the
 * signal is above an adaptive gate, and the coarse search is decimated.
 */
export class MicPipeline {
  private ring: Float32Array;
  private pos = 0;
  private filled = 0;
  private sinceHop = 0;
  private total = 0;
  private onset: OnsetDetector;
  private win: number;
  private hop: number;
  private scratch: Float32Array;
  private chromaWin = 4096;
  private chromaRing: Float32Array;
  private chromaPos = 0;
  private chromaFilled = 0;
  private chromaScratch: Float32Array;
  private noise = 0.001;
  /** Raw PCM tap (e.g. for the recorder). Called with every chunk as received. */
  onRaw?: (chunk: Float32Array, sr: number) => void;
  onFrame?: (f: Frame) => void;
  onOnset?: (tMs: number) => void;

  constructor(private opts: PipelineOptions = {}) {
    this.win = opts.window ?? 2048;
    this.hop = opts.hop ?? 1024;
    this.ring = new Float32Array(this.win);
    this.scratch = new Float32Array(this.win);
    this.chromaRing = new Float32Array(opts.chroma ? this.chromaWin : 0);
    this.chromaScratch = new Float32Array(opts.chroma ? this.chromaWin : 0);
    this.onset = new OnsetDetector(opts.onsetFloor !== undefined ? { floor: opts.onsetFloor } : {});
  }

  reset() {
    this.pos = 0; this.filled = 0; this.sinceHop = 0; this.total = 0;
    this.chromaPos = 0; this.chromaFilled = 0;
    this.noise = 0.001;
    this.onset.reset();
  }

  /** Current estimate of ambient noise (rms). */
  get noiseFloor() { return this.noise; }

  push(chunk: Float32Array, sr: number) {
    this.onRaw?.(chunk, sr);
    for (const t of this.onset.process(chunk, sr)) this.onOnset?.(t);
    const W = this.win;
    const doChroma = !!this.opts.chroma;
    for (let i = 0; i < chunk.length; i++) {
      this.ring[this.pos] = chunk[i];
      this.pos = this.pos + 1 === W ? 0 : this.pos + 1;
      if (this.filled < W) this.filled++;
      if (doChroma) {
        this.chromaRing[this.chromaPos] = chunk[i];
        this.chromaPos = this.chromaPos + 1 === this.chromaWin ? 0 : this.chromaPos + 1;
        if (this.chromaFilled < this.chromaWin) this.chromaFilled++;
      }
      this.total++;
      if (++this.sinceHop >= this.hop && this.filled === W) {
        this.sinceHop = 0;
        this.emit(sr);
      }
    }
  }

  private linearise(ring: Float32Array, pos: number, out: Float32Array) {
    const n = ring.length;
    out.set(ring.subarray(pos, n), 0);
    out.set(ring.subarray(0, pos), n - pos);
  }

  private emit(sr: number) {
    this.linearise(this.ring, this.pos, this.scratch);
    const level = rms(this.scratch);
    // adaptive noise floor: falls instantly, rises very slowly (so sustained notes never become "noise")
    this.noise = level < this.noise ? level : Math.min(level, this.noise * 1.003 + 1e-6);
    const base = this.opts.gate ?? 0.003;
    const gate = Math.min(0.02, Math.max(base, this.noise * 1.6));
    const minClarity = this.opts.minClarity ?? 0.85;
    let freq: number | null = null;
    let clarity = 0;
    let state: FrameState = level > gate * 0.5 ? 'unclear' : 'silent';
    if (level > gate) {
      const p = detectPitchFast(this.scratch, sr, { minHz: this.opts.minHz, maxHz: this.opts.maxHz, decimate: this.opts.decimate ?? 2 });
      if (p && p.clarity >= minClarity && p.freq >= (this.opts.minHz ?? 60) * 0.95 && p.freq <= (this.opts.maxHz ?? 1400) * 1.05) {
        freq = p.freq;
        clarity = p.clarity;
        state = 'pitched';
      } else if (p) clarity = p.clarity;
    }
    const a4 = this.opts.a4 ?? 440;
    const levelMargin = Math.max(0, Math.min(1, (level - gate) / (gate * 1.5)));
    const conf = freq ? Math.max(0, Math.min(1, ((clarity - minClarity) / (1 - minClarity)) * 0.6 + 0.4)) * (0.6 + 0.4 * levelMargin) : 0;
    const frame: Frame = {
      t: (this.total / sr) * 1000,
      rms: level,
      freq,
      midi: freq ? 69 + 12 * Math.log2(freq / a4) : null,
      clarity,
      conf,
      state,
      noise: this.noise,
    };
    if (this.opts.chroma && this.chromaFilled === this.chromaWin && level > gate) {
      this.linearise(this.chromaRing, this.chromaPos, this.chromaScratch);
      frame.chroma = chroma(this.chromaScratch, sr);
      if (this.opts.keepWindow) frame.window = this.chromaScratch.slice();
    }
    this.onFrame?.(frame);
  }
}
