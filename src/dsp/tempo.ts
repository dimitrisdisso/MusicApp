/** Tap tempo: median of recent inter-tap intervals, resets after a pause so a new tempo can be tapped in. */
export class TapTempo {
  private taps: number[] = [];
  constructor(private maxGapMs = 2200, private keep = 8) {}
  reset() { this.taps = []; }
  /** Register a tap at time `t` (ms). Returns the BPM once there are at least 2 taps. */
  tap(t: number): { bpm: number | null; taps: number } {
    if (this.taps.length && t - this.taps[this.taps.length - 1] > this.maxGapMs) this.taps = [];
    this.taps.push(t);
    if (this.taps.length > this.keep) this.taps.shift();
    return { bpm: this.bpm(), taps: this.taps.length };
  }
  bpm(): number | null {
    if (this.taps.length < 2) return null;
    const iv: number[] = [];
    for (let i = 1; i < this.taps.length; i++) iv.push(this.taps[i] - this.taps[i - 1]);
    const s = iv.slice().sort((a, b) => a - b);
    const med = s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
    // drop outliers (missed or doubled taps) before averaging
    const good = iv.filter((x) => Math.abs(x - med) < med * 0.3);
    const avg = good.reduce((a, b) => a + b, 0) / Math.max(1, good.length);
    return Math.round((60000 / avg) * 10) / 10;
  }
}
