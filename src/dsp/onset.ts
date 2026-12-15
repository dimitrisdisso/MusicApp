/**
 * Energy-based onset detector with 128-sample resolution (≈3 ms @ 44.1 kHz),
 * far finer than the pitch hop. Designed for plucked/struck sounds (guitar, claps, taps on a pad).
 */
export interface OnsetOptions {
  block?: number;
  floor?: number; // absolute RMS floor
  ratio?: number; // energy must exceed ratio × recent mean
  refractoryMs?: number;
}

export class OnsetDetector {
  private hist: number[] = [];
  private lastOnsetMs = -1e9;
  private carry: Float32Array;
  private fill = 0;
  private samplesSeen = 0;
  private readonly block: number;
  private readonly floor: number;
  private readonly ratio: number;
  private readonly refractoryMs: number;

  constructor(opts: OnsetOptions = {}) {
    this.block = opts.block ?? 128;
    this.floor = opts.floor ?? 0.02;
    this.ratio = opts.ratio ?? 2.6;
    this.refractoryMs = opts.refractoryMs ?? 90;
    this.carry = new Float32Array(this.block);
  }

  reset() {
    this.hist = [];
    this.fill = 0;
    this.samplesSeen = 0;
    this.lastOnsetMs = -1e9;
  }

  /** Feed samples; returns onset times in ms relative to the first sample ever fed (since reset). */
  process(chunk: ArrayLike<number>, sr: number): number[] {
    const onsets: number[] = [];
    for (let c = 0; c < chunk.length; c++) {
      this.carry[this.fill++] = chunk[c];
      if (this.fill < this.block) continue;
      this.fill = 0;
      let e = 0;
      for (let i = 0; i < this.block; i++) e += this.carry[i] * this.carry[i];
      e = Math.sqrt(e / this.block);
      const tMs = ((this.samplesSeen + this.block / 2) / sr) * 1000;
      this.samplesSeen += this.block;
      const n = this.hist.length;
      if (n >= 6) {
        let mean = 0;
        const from = Math.max(0, n - 10);
        for (let i = from; i < n - 1; i++) mean += this.hist[i];
        mean /= Math.max(1, n - 1 - from);
        const prev = this.hist[n - 1];
        if (e > this.floor && e > this.ratio * Math.max(mean, 0.004) && e > prev && tMs - this.lastOnsetMs > this.refractoryMs) {
          // rising edge: report the start of the block that crossed
          onsets.push(tMs - ((this.block / sr) * 1000) / 2);
          this.lastOnsetMs = tMs;
        }
      }
      this.hist.push(e);
      if (this.hist.length > 64) this.hist.shift();
    }
    return onsets;
  }
}
