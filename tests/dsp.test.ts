import { detectPitch } from '../src/dsp/pitch';
import { MicPipeline, Frame } from '../src/dsp/pipeline';
import { OnsetDetector } from '../src/dsp/onset';
import { scoreHold, scoreTaps, scoreVibrato, scoreBend, scoreBreath, scoreChord, extremeStable, centsOff, analyseVibrato } from '../src/dsp/analysis';
import { tone, mix, pluckTrain, midiHz, SR } from './signals';

const freqToMidi = (f: number) => 69 + 12 * Math.log2(f / 440);

function run(sig: Float32Array, opts: ConstructorParameters<typeof MicPipeline>[0] = {}, chunk = 480) {
  const frames: Frame[] = [];
  const onsets: number[] = [];
  const p = new MicPipeline(opts);
  p.onFrame = (f) => frames.push(f);
  p.onOnset = (t) => onsets.push(t);
  for (let i = 0; i < sig.length; i += chunk) p.push(sig.subarray(i, Math.min(sig.length, i + chunk)), SR);
  return { frames, onsets };
}

describe('pitch detection', () => {
  test.each([82.41, 110, 196, 261.63, 440, 880])('detects %p Hz within 5 cents', (f) => {
    const sig = tone(f, 0.2);
    const r = detectPitch(sig.subarray(0, 2048), SR)!;
    expect(r).not.toBeNull();
    expect(Math.abs(1200 * Math.log2(r.freq / f))).toBeLessThan(5);
    expect(r.clarity).toBeGreaterThan(0.9);
  });
  test('rejects noise', () => {
    const n = new Float32Array(2048).map(() => (Math.random() - 0.5) * 0.4);
    const r = detectPitch(n, SR);
    expect(r === null || r.clarity < 0.8).toBe(true);
  });
  test('fundamental-less (weak 1st harmonic) still octave-correct', () => {
    const sig = tone(130.81, 0.2, { harmonics: [0.4, 1, 0.8, 0.5] });
    const r = detectPitch(sig.subarray(0, 2048), SR)!;
    expect(Math.abs(1200 * Math.log2(r.freq / 130.81))).toBeLessThan(10);
  });
});

describe('pipeline & hold scoring', () => {
  test('in-tune note scores high, flat note scores lower with negative bias', () => {
    const target = 69;
    const good = run(tone(440, 1.5)).frames.filter((f) => f.t > 300);
    const flat = run(tone(midiHz(69 - 0.4), 1.5)).frames.filter((f) => f.t > 300); // 40 cents flat
    const g = scoreHold(good, target, 30);
    const f = scoreHold(flat, target, 30);
    expect(g.score).toBeGreaterThan(95);
    expect(Math.abs(g.meanCents)).toBeLessThan(6);
    expect(f.score).toBeLessThan(g.score);
    expect(f.meanCents).toBeLessThan(-30);
  });
  test('octave-agnostic singing', () => {
    const fr = run(tone(220, 1.2)).frames.filter((f) => f.t > 300);
    expect(scoreHold(fr, 69, 30, true).score).toBeGreaterThan(95);
    expect(scoreHold(fr, 69, 30, false).score).toBeLessThan(5);
    expect(centsOff(57, 69, true)).toBeCloseTo(0);
  });
  test('silence is unvoiced', () => {
    const fr = run(new Float32Array(SR)).frames;
    expect(fr.every((f) => f.midi === null)).toBe(true);
    expect(scoreHold(fr, 60, 30).score).toBe(0);
  });
  test('stable-note range extraction', () => {
    const sig = new Float32Array(SR * 4);
    sig.set(tone(130.81, 1.5), 0);
    sig.set(tone(523.25, 1.5), SR * 2);
    const { frames } = run(sig);
    expect(extremeStable(frames, 'low')).toBeCloseTo(48, 0);
    expect(extremeStable(frames, 'high')).toBeCloseTo(72, 0);
  });
});

describe('vibrato, bend, breath', () => {
  test('vibrato rate & depth are measured', () => {
    const { frames } = run(tone(330, 2, { vibratoHz: 6, vibratoCents: 40 }));
    const a = analyseVibrato(frames);
    expect(a.rateHz).toBeGreaterThan(5);
    expect(a.rateHz).toBeLessThan(7);
    expect(a.depthCents).toBeGreaterThan(25);
    expect(a.depthCents).toBeLessThan(55);
    const s = scoreVibrato(frames, { minRate: 4.5, maxRate: 7.5, minDepth: 20, maxDepth: 80 });
    expect(s.score).toBeGreaterThan(80);
  });
  test('a straight tone has no vibrato score', () => {
    const { frames } = run(tone(330, 2));
    expect(scoreVibrato(frames, { minRate: 4.5, maxRate: 7.5, minDepth: 20, maxDepth: 80 }).score).toBeLessThan(60);
  });
  test('whole-step bend', () => {
    // 0.6s at E4 (64), then ramp up to F#4 (66) and hold
    const sr = SR;
    const n = sr * 2;
    const sig = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const m = t < 0.6 ? 64 : t < 1.0 ? 64 + (2 * (t - 0.6)) / 0.4 : 66;
      ph += (2 * Math.PI * midiHz(m)) / sr;
      sig[i] = 0.35 * (Math.sin(ph) + 0.4 * Math.sin(2 * ph));
    }
    const { frames } = run(sig);
    const r = scoreBend(frames, 64, 2);
    expect(r.score).toBeGreaterThan(85);
    expect(scoreBend(frames, 64, 1).score).toBeLessThan(r.score);
    const unbent = run(tone(midiHz(64), 2)).frames;
    expect(scoreBend(unbent, 64, 2).score).toBeLessThan(10);
  });
  test('breath', () => {
    const long = new Float32Array(SR * 4);
    long.set(tone(300, 3.2, { amp: 0.3 }), 0);
    const short = new Float32Array(SR * 4);
    short.set(tone(300, 1, { amp: 0.3 }), 0);
    const a = scoreBreath(run(long).frames, 3);
    const b = scoreBreath(run(short).frames, 3);
    expect(a.seconds).toBeGreaterThan(2.8);
    expect(a.score).toBeGreaterThan(b.score + 30);
  });
});

describe('onsets & taps', () => {
  test('detects plucks within 12 ms', () => {
    const times = [300, 800, 1300, 1550, 2100];
    const { onsets } = run(pluckTrain(times, 2.8));
    expect(onsets.length).toBe(times.length);
    onsets.forEach((o, i) => expect(Math.abs(o - times[i])).toBeLessThan(12));
  });
  test('ignores steady noise floor', () => {
    const quiet = new Float32Array(SR).map(() => (Math.random() - 0.5) * 0.004);
    const d = new OnsetDetector();
    expect(d.process(quiet, SR)).toHaveLength(0);
  });
  test('tap scoring', () => {
    const exp = [0, 500, 1000, 1500];
    const perfect = scoreTaps(exp, [0, 500, 1000, 1500], 120);
    expect(perfect.score).toBe(100);
    const late = scoreTaps(exp, [40, 540, 1040, 1540], 120);
    expect(late.meanErrMs).toBe(40);
    expect(late.stdErrMs).toBe(0);
    expect(late.score).toBeLessThan(perfect.score);
    const missing = scoreTaps(exp, [0, 500], 120);
    expect(missing.misses).toBe(2);
    expect(missing.score).toBe(50);
    const spam = scoreTaps(exp, [0, 100, 500, 600, 1000, 1500], 120);
    expect(spam.extras).toBe(2);
    expect(spam.score).toBeLessThan(100);
  });
});

describe('chord detection', () => {
  const chord = (midis: number[]) => mix(...midis.map((m) => tone(midiHz(m), 0.6, { harmonics: [1, 0.6, 0.4, 0.25, 0.15] })));
  test('C major recognised, G major rejected', () => {
    const { frames } = run(chord([48, 52, 55, 60, 64]), { chroma: true });
    const withC = scoreChord(frames, [0, 4, 7]);
    const asG = scoreChord(frames, [7, 11, 2]);
    expect(withC.score).toBeGreaterThan(60);
    expect(asG.score).toBeLessThan(withC.score - 30);
  });
  test('A minor vs C major discriminated', () => {
    const { frames } = run(chord([45, 52, 57, 60, 64]), { chroma: true });
    expect(scoreChord(frames, [9, 0, 4]).score).toBeGreaterThan(scoreChord(frames, [0, 4, 7]).score);
  });
});

void freqToMidi;
