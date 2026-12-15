import type { MicPipeline } from '@/dsp/pipeline';

/** Synthetic microphone: a controllable oscillator pushed into the pipeline at real-time pace. */
export function startVirtualMic(pipeline: MicPipeline, sr = 44100) {
  const CH = 1024;
  let freq = 0;
  let amp = 0.35;
  let vibHz = 0, vibCents = 0;
  let glideTo: { f: number; until: number; from: number; start: number } | null = null;
  let phase = 0;
  let sampleIdx = 0;
  let env = 1;
  let pluckDecay = false; let decayRate = 0.99996;
  const t0 = performance.now();
  let produced = 0;
  const timer = setInterval(() => {
    // produce as many chunks as wall-clock demands
    const due = Math.floor(((performance.now() - t0) / 1000) * sr);
    while (produced + CH <= due) {
      const buf = new Float32Array(CH);
      for (let i = 0; i < CH; i++) {
        const t = (sampleIdx + i) / sr;
        let f = freq;
        if (glideTo) {
          const nowMs = performance.now();
          const u = Math.min(1, (nowMs - glideTo.start) / (glideTo.until - glideTo.start));
          f = glideTo.from * Math.pow(glideTo.f / glideTo.from, u);
        }
        if (f > 0) {
          const cents = vibHz ? vibCents * Math.sin(2 * Math.PI * vibHz * t) : 0;
          phase += (2 * Math.PI * f * Math.pow(2, cents / 1200)) / sr;
          const e = pluckDecay ? env : 1;
          buf[i] = amp * e * (Math.sin(phase) + 0.45 * Math.sin(2 * phase) + 0.2 * Math.sin(3 * phase)) / 1.65;
          if (pluckDecay) env *= decayRate;
        }
      }
      sampleIdx += CH;
      produced += CH;
      pipeline.push(buf, sr);
    }
  }, 10);
  const api = {
    /** Sustained tone (Hz). 0 = silence. */
    tone(hz: number, opts: { amp?: number; vibHz?: number; vibCents?: number } = {}) {
      freq = hz; glideTo = null; pluckDecay = false; env = 1;
      amp = opts.amp ?? 0.35; vibHz = opts.vibHz ?? 0; vibCents = opts.vibCents ?? 0;
    },
    glide(fromHz: number, toHz: number, ms: number) {
      freq = fromHz; pluckDecay = false; amp = 0.35; vibHz = 0;
      glideTo = { from: fromHz, f: toHz, start: performance.now(), until: performance.now() + ms };
    },
    /** Plucked note: instant attack then exponential decay. */
    pluck(hz: number, decay = 0.99996) {
      freq = hz; glideTo = null; vibHz = 0; amp = 0.5; env = 1; pluckDecay = true; decayRate = decay;
    },
    silence() { freq = 0; glideTo = null; pluckDecay = false; },
    startedAt: t0,
  };
  (globalThis as any).__etude_mic = api;
  return { origin: t0, async stop() { clearInterval(timer); delete (globalThis as any).__etude_mic; } };
}
