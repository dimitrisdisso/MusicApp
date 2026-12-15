import { MicPipeline, Frame } from '@/dsp/pipeline';
import { PitchTracker } from '@/dsp/tracker';
import { assessWindow } from '@/dsp/reliability';
import { median } from '@/dsp/analysis';
import * as S from './synth';

function run(sig: Float32Array, opts: ConstructorParameters<typeof MicPipeline>[0] = {}) {
  const pipe = new MicPipeline({ minHz: 60, maxHz: 1400, ...opts });
  const frames: Frame[] = [];
  pipe.onFrame = (f) => frames.push(f);
  S.feed(pipe, sig);
  return frames;
}
const centsErr = (f: number, target: number) => 1200 * Math.log2(f / target);
const steady = (fr: Frame[]) => fr.filter((f) => f.t > 400 && f.freq);

describe('pitch accuracy on physical signals', () => {
  beforeEach(() => S.resetSeed());

  test.each([40, 45, 50, 55, 59, 64, 69, 76, 81])('plucked string MIDI %i within 2 cents', (m) => {
    const fr = steady(run(S.pluckedString(S.hz(m), 1.8), { window: 4096 }));
    expect(fr.length).toBeGreaterThan(10);
    const errs = fr.map((f) => centsErr(f.freq!, S.hz(m)));
    expect(Math.abs(median(errs))).toBeLessThan(2);
    expect(fr.filter((f) => Math.abs(centsErr(f.freq!, S.hz(m))) > 50).length).toBe(0);
  });

  test.each([['a', 48], ['e', 55], ['i', 60], ['o', 64], ['u', 72], ['a', 79]] as const)('sung vowel /%s/ MIDI %i within 3 cents, no octave errors', (v, m) => {
    const fr = steady(run(S.voice(S.hz(m), 1.6, { vowel: v })));
    expect(fr.length).toBeGreaterThan(15);
    expect(Math.abs(median(fr.map((f) => centsErr(f.freq!, S.hz(m)))))).toBeLessThan(3);
    expect(fr.filter((f) => Math.abs(centsErr(f.freq!, S.hz(m))) > 80).length / fr.length).toBeLessThan(0.03);
  });

  test('weak-fundamental low string (fundamental 12 dB below 2nd harmonic) is not read an octave high', () => {
    const fr = steady(run(S.pluckedString(S.hz(40), 2, { weakFundamental: 0.25 }), { window: 4096 }));
    expect(fr.length).toBeGreaterThan(10);
    expect(Math.abs(median(fr.map((f) => centsErr(f.freq!, S.hz(40)))))).toBeLessThan(3);
    expect(fr.filter((f) => Math.abs(centsErr(f.freq!, S.hz(40))) > 100).length / fr.length).toBeLessThan(0.05);
  });

  test('Karplus-Strong strings (different physics) are read within 15 cents', () => {
    for (const m of [40, 52, 64]) {
      const fr = steady(run(S.karplusStrong(S.hz(m), 1.8), { window: 4096 }));
      expect(fr.length).toBeGreaterThan(8);
      expect(Math.abs(median(fr.map((f) => centsErr(f.freq!, S.hz(m)))))).toBeLessThan(15);
    }
  });

  test('detects deliberate detuning (+30¢, −45¢) accurately', () => {
    for (const c of [30, -45, 12]) {
      const target = S.hz(57) * Math.pow(2, c / 1200);
      const fr = steady(run(S.voice(target, 1.4)));
      expect(Math.abs(median(fr.map((f) => centsErr(f.freq!, S.hz(57)))) - c)).toBeLessThan(3);
    }
  });

  test('vibrato: mean pitch is the centre; wobble reflects depth', () => {
    const fr = steady(run(S.voice(S.hz(60), 2.2, { vibratoHz: 5.5, vibratoCents: 40 })));
    const errs = fr.map((f) => centsErr(f.freq!, S.hz(60)));
    expect(Math.abs(errs.reduce((a, b) => a + b, 0) / errs.length)).toBeLessThan(8);
    expect(Math.max(...errs) - Math.min(...errs)).toBeGreaterThan(55);
  });

  test('silence and pure noise never produce a pitch', () => {
    for (const sig of [S.silence(2), S.whiteNoise(3, 0.05), S.pinkNoise(3, 0.1), S.whiteNoise(2, 0.3)]) {
      const fr = run(sig);
      expect(fr.filter((f) => f.freq !== null).length / fr.length).toBeLessThan(0.04);
    }
  });

  test('a quiet voice (phone mic, normal speaking distance) is still detected accurately', () => {
    for (const amp of [0.02, 0.01, 0.007]) {
      const sig = S.voice(S.hz(57), 2, { amp });
      let sum = 0; for (const x of sig) sum += x * x;
      const fr = steady(run(sig));
      expect(fr.length).toBeGreaterThan(30);
      expect(fr.every((f) => Math.abs(centsErr(f.freq!, S.hz(57))) < 15)).toBe(true);
      expect(Math.sqrt(sum / sig.length)).toBeLessThan(0.03);
    }
  });

  test('mains hum alone is not mistaken for a played note once it is below voice level', () => {
    const fr = run(S.hum(3, 0.004));
    expect(fr.filter((f) => f.freq !== null).length).toBe(0);
  });

  test.each([20, 12, 6])('voice in white noise at %i dB SNR keeps the right pitch or abstains', (snr) => {
    const sig = S.withSnr(S.voice(S.hz(62), 2, {}), S.whiteNoise(2, 0.1), snr);
    const fr = steady(run(sig));
    const wrong = fr.filter((f) => Math.abs(centsErr(f.freq!, S.hz(62))) > 50);
    expect(wrong.length / Math.max(1, fr.length)).toBeLessThan(0.05);
    if (snr >= 12) expect(fr.length).toBeGreaterThan(20);
  });

  test('guitar with 50 Hz hum and pink noise still reads the string', () => {
    const sig = S.addSignals(S.pluckedString(S.hz(52), 1.8), S.hum(1.8, 0.02), S.pinkNoise(1.8, 0.01));
    const fr = steady(run(sig, { window: 4096 }));
    expect(fr.length).toBeGreaterThan(10);
    expect(Math.abs(median(fr.map((f) => centsErr(f.freq!, S.hz(52)))))).toBeLessThan(3);
  });

  test('room reverb does not break steady-note pitch', () => {
    const fr = steady(run(S.room(S.voice(S.hz(64), 2, {}), 0.6, 0.5)));
    expect(Math.abs(median(fr.map((f) => centsErr(f.freq!, S.hz(64)))))).toBeLessThan(6);
  });

  test('glide is tracked continuously', () => {
    const fr = run(S.voice(S.hz(55), 2, { glideTo: S.hz(67) })).filter((f) => f.freq);
    const first = fr.filter((f) => f.t < 500), last = fr.filter((f) => f.t > 1500);
    expect(median(first.map((f) => f.midi!))).toBeLessThan(58);
    expect(median(last.map((f) => f.midi!))).toBeGreaterThan(64);
  });

  test('frame states: silent / pitched, and confidence is higher for clean tones', () => {
    const fr = run(S.concat(S.silence(0.8), S.voice(S.hz(60), 1.2, {}), S.silence(0.6)));
    expect(fr[3].state).toBe('silent');
    const mid = fr.filter((f) => f.t > 1200 && f.t < 1800);
    expect(mid.every((f) => f.state === 'pitched')).toBe(true);
    expect(median(mid.map((f) => f.conf!))).toBeGreaterThan(0.6);
    expect(fr[fr.length - 2].state).not.toBe('pitched');
  });
});

describe('PitchTracker', () => {
  test('reading is stable and cents are measured against the nearest note', () => {
    const fr = run(S.voice(S.hz(57) * Math.pow(2, 20 / 1200), 1.5, {}));
    const tr = new PitchTracker();
    const outs = fr.map((f) => tr.update(f)).filter((o) => o.state === 'locked');
    const last = outs[outs.length - 1];
    expect(last.note).toBe('A3');
    expect(Math.abs(last.cents! - 20)).toBeLessThan(4);
    expect(last.conf).toBeGreaterThan(0.5);
  });

  test('single-frame octave glitches are rejected', () => {
    const tr = new PitchTracker();
    const mk = (midi: number | null, t: number): Frame => ({ t, rms: 0.1, freq: midi ? 440 * Math.pow(2, (midi - 69) / 12) : null, midi, clarity: 0.95, conf: 0.9, state: midi ? 'pitched' : 'unclear' });
    for (let i = 0; i < 8; i++) tr.update(mk(60, i * 23));
    const g = tr.update(mk(72, 200));
    expect(g.nearest).toBe(60);
    for (let i = 0; i < 4; i++) tr.update(mk(60, 220 + i * 23));
    // a real jump (3 agreeing frames) is accepted
    let o = tr.update(mk(67, 400)); o = tr.update(mk(67, 423)); o = tr.update(mk(67, 446));
    expect(o.nearest).toBe(67);
  });

  test('state falls back to silent/unclear and never keeps a stale note', () => {
    const tr = new PitchTracker();
    const f = (midi: number | null, rms: number, t: number): Frame => ({ t, rms, freq: midi ? 440 : null, midi, clarity: 0.9, conf: 0.9 });
    for (let i = 0; i < 6; i++) tr.update(f(60, 0.1, i));
    let o;
    for (let i = 0; i < 10; i++) o = tr.update(f(null, 0.001, 10 + i));
    expect(o!.state).toBe('silent');
    for (let i = 0; i < 10; i++) o = tr.update(f(null, 0.05, 30 + i));
    expect(o!.state).toBe('unclear');
    expect(o!.note).toBeNull();
  });
});

describe('reliability assessment', () => {
  const frames = (sig: Float32Array) => run(sig).filter((f) => f.t > 300);
  test('clean sung note is reliable', () => {
    expect(assessWindow(frames(S.voice(S.hz(60), 1.5, {}))).reliable).toBe(true);
  });
  test('silence is reported as silent, not scored', () => {
    const a = assessWindow(frames(S.silence(1.5)));
    expect(a.reliable).toBe(false);
    expect(a.reason).toBe('silent');
  });
  test('loud noise is "unclear", never reliable', () => {
    const a = assessWindow(frames(S.whiteNoise(1.5, 0.3)));
    expect(a.reliable).toBe(false);
    expect(a.reason).toBe('unclear');
  });
  test('very quiet tone is rejected as quiet/silent', () => {
    const a = assessWindow(frames(S.scale(S.voice(S.hz(60), 1.5, {}), 0.01)));
    expect(a.reliable).toBe(false);
  });
  test('too-short window is rejected', () => {
    expect(assessWindow(run(S.voice(S.hz(60), 1, {})).slice(0, 3)).reason).toBe('short');
  });
  test('voice buried in noise at 0 dB is not trusted', () => {
    const a = assessWindow(frames(S.withSnr(S.voice(S.hz(60), 2, {}), S.whiteNoise(2, 0.2), 0)));
    expect(a.reliable).toBe(false);
  });
});
