import { detectNotes as dn, recogniseChord as rc } from '@/dsp/polyphonic';
import { MicPipeline, Frame } from '@/dsp/pipeline';
import * as S from './synth';

const CHORDS: Record<string, number[]> = {
  C: [48, 52, 55, 60, 64], G: [43, 47, 50, 55, 59, 67], D: [50, 57, 62, 66], A: [45, 52, 57, 61, 64], E: [40, 47, 52, 56, 59, 64],
  Am: [45, 52, 57, 60, 64], Em: [40, 47, 52, 55, 59, 64], Dm: [50, 57, 62, 65], F: [41, 48, 53, 57, 60, 65], G7: [43, 47, 50, 55, 59, 65],
  Cmaj7: [48, 52, 55, 59, 64], Asus4: [45, 52, 57, 62, 64], Dsus2: [50, 57, 62, 64], E7: [40, 47, 50, 56, 59, 64],
};
const detectNotes = (b: Float32Array) => dn(b, S.SR);
const recogniseChord = (b: Float32Array) => rc(b, S.SR);
const memo = new Map<string, Float32Array>();
const string_ = (m: number) => { const k = String(m); if (!memo.has(k)) memo.set(k, S.pluckedString(S.hz(m), 1.4)); return memo.get(k)!; };
const win = (sig: Float32Array, from = 0.25, n = 8192) => sig.slice(Math.floor(from * S.SR), Math.floor(from * S.SR) + n);

describe('polyphonic note detection', () => {
  beforeEach(() => S.resetSeed());
  test('two simultaneous notes are both found', () => {
    const sig = S.addSignals(S.pluckedString(S.hz(52), 1), S.pluckedString(S.hz(59), 1));
    const n = detectNotes(win(sig));
    const mids = n.map((x) => Math.round(x.midi));
    expect(mids).toContain(52);
    expect(mids).toContain(59);
  });
  test('single note: exactly that note, accurate to 5 cents', () => {
    const n = detectNotes(win(S.pluckedString(S.hz(57), 1)));
    expect(Math.round(n[0].midi)).toBe(57);
    expect(Math.abs((n[0].midi - 57) * 100)).toBeLessThan(5);
    expect(n.filter((x) => x.strength > 0.5).length).toBe(1);
  });
  test('no notes in noise or silence', () => {
    expect(detectNotes(win(S.silence(1)))).toHaveLength(0);
    expect(detectNotes(win(S.whiteNoise(1, 0.2)))).toHaveLength(0);
    expect(detectNotes(win(S.pinkNoise(1, 0.2)))).toHaveLength(0);
  });
});

describe('chord recognition from strummed guitar signals', () => {
  beforeEach(() => S.resetSeed());
  test.each(Object.keys(CHORDS))('%s is recognised', (name) => {
    const add = S.addSignals(...CHORDS[name].map((m) => S.scale(string_(m), 0.5)));
    const g = recogniseChord(win(add));
    expect(g).not.toBeNull();
    const want = name.replace('maj7', 'maj7');
    expect(g!.name.replace('♯', '#').replace('♭', 'b')).toBe(want.replace('m7', 'm7'));
    expect(g!.confidence).toBeGreaterThan(0.4);
  });
  test.each(['E', 'F', 'A', 'G'])('%s is recognised across 6 random pluck phases', (name) => {
    let ok = 0;
    for (let seed = 1; seed <= 6; seed++) {
      S.resetSeed(seed * 7919);
      const add = S.addSignals(...CHORDS[name].map((m) => S.scale(S.pluckedString(S.hz(m), 0.9), 0.5)));
      if (recogniseChord(win(add)) ?.name.replace('♯', '#') === name) ok++;
    }
    expect(ok).toBeGreaterThanOrEqual(5);
  });
  test('a single note or an open fifth is NOT labelled as a chord', () => {
    expect(recogniseChord(win(S.pluckedString(S.hz(52), 1)))).toBeNull();
    const fifth = S.addSignals(S.pluckedString(S.hz(45), 1), S.pluckedString(S.hz(52), 1));
    expect(recogniseChord(win(fifth))).toBeNull();
  });
  test('noise is not a chord', () => {
    expect(recogniseChord(win(S.whiteNoise(1, 0.2)))).toBeNull();
    expect(recogniseChord(win(S.pinkNoise(1, 0.2)))).toBeNull();
  });
  test('a chord with background noise (12 dB SNR) is still right', () => {
    const add = S.addSignals(...CHORDS.Am.map((m) => S.scale(string_(m), 0.5)));
    const noisy = S.withSnr(add, S.pinkNoise(1.4, 0.1), 12);
    expect(recogniseChord(win(noisy))?.name).toBe('Am');
  });
});

void MicPipeline; void ({} as Frame);
