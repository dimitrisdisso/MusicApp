import type { AudioEvent } from './types';
import { midiToFreq } from '@/music/theory';
import { nearestSample, type Kind } from './samples';

/**
 * Subtractive/additive synth + drum kit written against the Web Audio API surface that both
 * browsers and react-native-audio-api implement. `ctx` is typed loosely on purpose.
 */
const noiseCache = new WeakMap<object, any>();
function noiseBuffer(ctx: any) {
  let b = noiseCache.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 1.0);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = new Float32Array(len);
    let s = 22222;
    for (let i = 0; i < len; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
    b.copyToChannel(d, 0);
    noiseCache.set(ctx, b);
  }
  return b;
}

export function scheduleEvents(ctx: any, dest: any, events: AudioEvent[], when: number): (() => void)[] {
  const stoppers: (() => void)[] = [];
  const reg = (...nodes: any[]) =>
    stoppers.push(() => {
      for (const n of nodes) {
        try { n.stop?.(); } catch {}
      }
    });

  const noise = (g: any, at: number, dur: number, filt: { type: string; f: number; q?: number } | null, off = 0) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    let node: any = src;
    if (filt) {
      const f = ctx.createBiquadFilter();
      f.type = filt.type;
      f.frequency.value = filt.f;
      if (filt.q) f.Q.value = filt.q;
      src.connect(f);
      node = f;
    }
    node.connect(g);
    src.start(at, off % 0.5);
    src.stop(at + dur);
    reg(src);
  };
  const osc = (type: string, f0: number, at: number, dur: number, out: any, f1?: number, fT?: number) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    if (f1 !== undefined) o.frequency.exponentialRampToValueAtTime(f1, at + (fT ?? dur));
    o.connect(out);
    o.start(at);
    o.stop(at + dur);
    reg(o);
    return o;
  };
  const env = (g: any, at: number, peak: number, attack: number, decayTo: number, end: number) => {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, decayTo), end);
  };

  /** Play a recorded note with a short release at the end of its duration. */
  type Look = { gain: number; rel: number; sustained?: boolean };
  const LOOK: Record<Kind, Look> = {
    piano: { gain: 0.7, rel: 0.35 }, guitar: { gain: 0.7, rel: 0.18 }, bass: { gain: 0.9, rel: 0.12 },
    organ: { gain: 0.5, rel: 0.1, sustained: true }, strings: { gain: 0.5, rel: 0.2, sustained: true }, choir: { gain: 0.6, rel: 0.15, sustained: true },
  };
  const sampled = (kind: Kind, ev: AudioEvent, at: number, peak: number, g: any): boolean => {
    const midi = ev.midi ?? 60;
    const s = nearestSample(ctx, kind, midi);
    if (!s) return false;
    const L = LOOK[kind];
    const src = ctx.createBufferSource();
    src.buffer = s.buf;
    src.playbackRate.setValueAtTime(s.rate, at);
    // glide: bend the sample's pitch from the start note to the end note
    if (ev.toMidi !== undefined) src.playbackRate.exponentialRampToValueAtTime(Math.pow(2, (ev.toMidi - s.midi) / 12), at + ev.dur);
    // sustained voices (organ, strings, choir) loop the steady middle of the sample when a note outlasts it
    const len: number = s.buf.duration ?? 0;
    const loops = !!L.sustained && len > 0.8 && ev.dur > len - 0.25;
    if (loops) { src.loop = true; src.loopStart = len * 0.35; src.loopEnd = len * 0.9; }
    const hold = Math.max(0.12, L.sustained && !loops ? Math.min(ev.dur, len || 2.9) : ev.dur);
    const a = L.sustained ? 0.03 : 0.003;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak * L.gain, at + a);
    g.gain.setValueAtTime(peak * L.gain, at + hold);
    g.gain.linearRampToValueAtTime(0.0001, at + hold + L.rel);
    src.connect(g);
    src.start(at);
    src.stop(at + hold + L.rel + 0.02);
    reg(src);
    return true;
  };

  for (const ev of events) {
    const at = when + ev.t;
    const g = ctx.createGain();
    g.connect(dest);
    const peak = ev.gain ?? 0.5;

    switch (ev.voice) {
      case 'click':
      case 'accent': {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = ev.voice === 'accent' ? 1760 : 1175;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(peak * (ev.voice === 'accent' ? 0.55 : 0.38), at + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
        o.connect(g); o.start(at); o.stop(at + 0.06); reg(o);
        break;
      }
      case 'pluck': {
        if (sampled('guitar', ev, at, peak, g)) break;
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiToFreq(ev.midi ?? 60);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(3200, at);
        f.frequency.exponentialRampToValueAtTime(500, at + Math.max(0.2, ev.dur));
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(peak * 0.5, at + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.25, ev.dur * 1.2));
        o.connect(f); f.connect(g); o.start(at); o.stop(at + Math.max(0.3, ev.dur * 1.3)); reg(o);
        break;
      }
      case 'kick': {
        env(g, at, peak * 1.1, 0.002, 0.001, at + 0.42);
        osc('sine', 160, at, 0.45, g, 42, 0.14);
        const gc = ctx.createGain(); gc.connect(dest); env(gc, at, peak * 0.25, 0.001, 0.001, at + 0.012);
        noise(gc, at, 0.02, { type: 'lowpass', f: 3000 });
        break;
      }
      case 'snare': {
        env(g, at, peak * 0.8, 0.001, 0.001, at + 0.2);
        noise(g, at, 0.22, { type: 'highpass', f: 1400 });
        const gt = ctx.createGain(); gt.connect(dest); env(gt, at, peak * 0.5, 0.001, 0.001, at + 0.11);
        osc('triangle', 210, at, 0.12, gt, 150, 0.1);
        break;
      }
      case 'rim': {
        env(g, at, peak * 0.5, 0.001, 0.001, at + 0.04);
        osc('square', 820, at, 0.05, g);
        noise(g, at, 0.03, { type: 'bandpass', f: 2400, q: 2 });
        break;
      }
      case 'clap': {
        for (const o of [0, 0.011, 0.023]) {
          const gg = ctx.createGain(); gg.connect(dest);
          env(gg, at + o, peak * 0.55, 0.001, 0.001, at + o + (o === 0.023 ? 0.14 : 0.012));
          noise(gg, at + o, o === 0.023 ? 0.16 : 0.02, { type: 'bandpass', f: 1500, q: 1.2 }, o * 7);
        }
        break;
      }
      case 'hat': {
        env(g, at, peak * 0.42, 0.001, 0.001, at + 0.05);
        noise(g, at, 0.06, { type: 'highpass', f: 7200 });
        break;
      }
      case 'openhat': {
        env(g, at, peak * 0.4, 0.002, 0.001, at + 0.3);
        noise(g, at, 0.32, { type: 'highpass', f: 6500 });
        break;
      }
      case 'ride': {
        env(g, at, peak * 0.3, 0.001, 0.001, at + 0.5);
        noise(g, at, 0.5, { type: 'bandpass', f: 8200, q: 0.8 });
        osc('triangle', 3400, at, 0.4, g);
        break;
      }
      case 'tom': {
        const f = midiToFreq(ev.midi ?? 50);
        env(g, at, peak * 0.9, 0.002, 0.001, at + 0.38);
        osc('sine', f * 1.5, at, 0.4, g, f, 0.1);
        break;
      }
      case 'bass': {
        if (sampled('bass', ev, at, peak, g)) break;
        const f0 = midiToFreq(ev.midi ?? 36);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(900, at);
        lp.frequency.exponentialRampToValueAtTime(260, at + Math.max(0.15, ev.dur));
        lp.connect(g);
        const rel = Math.min(0.06, ev.dur * 0.3);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(peak * 0.7, at + 0.008);
        g.gain.setValueAtTime(peak * 0.6, Math.max(at + 0.009, at + ev.dur - rel));
        g.gain.exponentialRampToValueAtTime(0.0001, at + ev.dur);
        osc('sawtooth', f0, at, ev.dur + 0.02, lp);
        const sub = ctx.createGain(); sub.gain.value = 0.7; sub.connect(g);
        osc('sine', f0, at, ev.dur + 0.02, sub);
        break;
      }
      case 'piano': {
        if (sampled('piano', ev, at, peak, g)) break;
        // additive: fundamental + decaying partials, brightness fades with time and register
        const f0 = midiToFreq(ev.midi ?? 60);
        const decay = Math.max(0.9, Math.min(3.2, 3.6 - (ev.midi ?? 60) / 28 + ev.dur * 0.3));
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(Math.min(9000, f0 * 9), at);
        lp.frequency.exponentialRampToValueAtTime(Math.max(600, f0 * 2.2), at + decay * 0.7);
        lp.connect(g);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(peak * 0.55, at + 0.004);
        g.gain.exponentialRampToValueAtTime(peak * 0.14, at + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
        [[1, 1], [2, 0.5], [3, 0.28], [4, 0.17], [5, 0.09], [6, 0.05]].forEach(([k, a], i) => {
          const pg = ctx.createGain(); pg.gain.value = a * (i === 0 ? 1 : 0.9); pg.connect(lp);
          const o = osc(i === 0 ? 'triangle' : 'sine', f0 * k * (1 + 0.00003 * k * k), at, decay + 0.05, pg);
          void o;
        });
        break;
      }
      case 'pad':
      case 'organ': {
        if (sampled(ev.voice === 'pad' ? 'strings' : 'organ', ev, at, peak, g)) break;
        const f0 = midiToFreq(ev.midi ?? 60);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = ev.voice === 'pad' ? 1400 : 2600;
        lp.connect(g);
        const a = ev.voice === 'pad' ? Math.min(0.25, ev.dur * 0.3) : 0.012;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(peak * 0.3, at + a);
        g.gain.setValueAtTime(peak * 0.26, Math.max(at + a + 0.001, at + ev.dur - 0.08));
        g.gain.exponentialRampToValueAtTime(0.0001, at + ev.dur);
        osc(ev.voice === 'pad' ? 'sawtooth' : 'square', f0 * 0.997, at, ev.dur + 0.02, lp);
        osc(ev.voice === 'pad' ? 'sawtooth' : 'sine', f0 * 1.003, at, ev.dur + 0.02, lp);
        break;
      }
      default: {
        if (sampled(ev.voice === 'glide' ? 'choir' : 'piano', ev, at, peak, g)) break;
        // fallback if samples are unavailable: tone / soft / glide: sine + quiet triangle one octave up
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        o1.type = 'sine';
        o2.type = ev.voice === 'soft' ? 'sine' : 'triangle';
        const f0 = midiToFreq(ev.midi ?? 60);
        o1.frequency.setValueAtTime(f0, at);
        o2.frequency.setValueAtTime(f0 * 2, at);
        if (ev.voice === 'glide' && ev.toMidi !== undefined) {
          const f1 = midiToFreq(ev.toMidi);
          o1.frequency.exponentialRampToValueAtTime(f1, at + ev.dur);
          o2.frequency.exponentialRampToValueAtTime(f1 * 2, at + ev.dur);
        }
        const g2 = ctx.createGain();
        g2.gain.value = ev.voice === 'soft' ? 0.0 : 0.18;
        o2.connect(g2); g2.connect(g); o1.connect(g);
        const rel = Math.min(0.08, ev.dur * 0.3);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(peak * 0.5, at + 0.012);
        g.gain.setValueAtTime(peak * 0.42, Math.max(at + 0.013, at + ev.dur - rel));
        g.gain.exponentialRampToValueAtTime(0.0001, at + ev.dur);
        o1.start(at); o2.start(at); o1.stop(at + ev.dur + 0.02); o2.stop(at + ev.dur + 0.02);
        reg(o1, o2);
      }
    }
  }
  return stoppers;
}
