import type { MicPipeline } from '@/dsp/pipeline';

/** Captures the raw PCM flowing through a MicPipeline (the same samples the analysis hears). */
export class TakeRecorder {
  private chunks: Float32Array[] = [];
  private n = 0;
  private sr = 44100;
  active = false;
  constructor(private pipe: MicPipeline, private maxSec = 600) {}
  start() {
    this.chunks = []; this.n = 0; this.active = true;
    this.pipe.onRaw = (c, sr) => {
      if (!this.active) return;
      this.sr = sr;
      if (this.n / sr > this.maxSec) return;
      this.chunks.push(c.slice());
      this.n += c.length;
    };
  }
  get seconds() { return this.n / this.sr; }
  stop(): { pcm: Float32Array; sampleRate: number } {
    this.active = false;
    this.pipe.onRaw = undefined;
    const pcm = new Float32Array(this.n);
    let o = 0;
    for (const c of this.chunks) { pcm.set(c, o); o += c.length; }
    this.chunks = [];
    return { pcm, sampleRate: this.sr };
  }
}
