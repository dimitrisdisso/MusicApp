import { MicPipeline } from '@/dsp/pipeline';
import { TakeRecorder } from '@/audio/recorder';
import { encodeWav, decodeWav, floatToInt16, int16ToFloat, resample, envelope } from '@/audio/wav';
import { analysePcm, summarise, contour, compareTakes } from '@/dsp/offline';
import { heldNotes, rangeEdges, comfortableRange, voiceTypeHint } from '@/dsp/range';
import { Tuner, TUNINGS, nearestString } from '@/dsp/tuner';
import { Frame } from '@/dsp/pipeline';
import * as S from './synth';

describe('recording', () => {
  test('recorder captures exactly the samples that were fed, then they survive WAV and int16 storage', () => {
    const sig = S.voice(S.hz(57), 1.5, {});
    const pipe = new MicPipeline();
    const rec = new TakeRecorder(pipe);
    rec.start();
    S.feed(pipe, sig, S.SR, 777);
    const { pcm, sampleRate } = rec.stop();
    expect(sampleRate).toBe(S.SR);
    expect(pcm.length).toBe(sig.length);
    expect(Array.from(pcm.slice(1000, 1010))).toEqual(Array.from(sig.slice(1000, 1010)));
    const wav = decodeWav(encodeWav(pcm, sampleRate));
    expect(wav.sampleRate).toBe(S.SR);
    expect(wav.pcm.length).toBe(pcm.length);
    let maxErr = 0; for (let i = 0; i < pcm.length; i++) maxErr = Math.max(maxErr, Math.abs(wav.pcm[i] - pcm[i]));
    expect(maxErr).toBeLessThan(1 / 16000);
    expect(int16ToFloat(floatToInt16(pcm))[5000]).toBeCloseTo(pcm[5000], 3);
  });

  test('stopping ends capture', () => {
    const pipe = new MicPipeline();
    const rec = new TakeRecorder(pipe);
    rec.start(); S.feed(pipe, S.silence(0.5)); rec.stop(); S.feed(pipe, S.silence(0.5));
    expect(rec.seconds).toBeCloseTo(0.5, 1);
  });

  test('a recorded take analyses to the same pitch as it was sung; resampling keeps pitch', () => {
    const pcm = S.voice(S.hz(60), 2, {});
    const a = analysePcm(pcm, S.SR);
    const s = summarise(a);
    expect(s.lowest).toBe(60);
    expect(Math.abs(s.centsFromGrid!)).toBeLessThan(4);
    const r = analysePcm(resample(pcm, S.SR, 22050), 22050);
    expect(summarise(r).lowest).toBe(60);
  });

  test('envelope for the waveform view has the right size and bounds', () => {
    const e = envelope(S.voice(S.hz(60), 1, {}), 100);
    expect(e).toHaveLength(200);
    for (let i = 0; i < 100; i++) expect(e[i * 2]).toBeLessThanOrEqual(e[i * 2 + 1]);
  });

  test('compare: the in-tune take beats the flat one on intonation', () => {
    const notes = [57, 60, 64, 60, 57];
    const mk = (cents: number) => S.concat(...notes.map((m) => S.fade(S.voice(S.hz(m) * Math.pow(2, cents / 1200), 0.7, {}))), S.silence(0.1));
    const good = analysePcm(mk(3), S.SR), bad = analysePcm(mk(-38), S.SR);
    const sg = summarise(good), sb = summarise(bad);
    const c = compareTakes(sg, contour(good), sb, contour(bad));
    expect(sg.intonation!).toBeLessThan(sb.intonation!);
    expect(c.intonationDelta!).toBeLessThan(-10);
    expect(c.verdict[0]).toMatch(/Take A is/);
  });
});

describe('vocal range logic', () => {
  const frames = (sig: Float32Array) => analysePcm(sig, S.SR).frames;
  test('held notes are found; a short squeak is not a note', () => {
    const sig = S.concat(S.fade(S.voice(S.hz(48), 1, {})), S.silence(0.2), S.fade(S.voice(S.hz(76), 0.18, {})), S.silence(0.2), S.fade(S.voice(S.hz(67), 1, {})));
    const h = heldNotes(frames(sig));
    expect(h.map((n) => Math.round(n.midi))).toEqual([48, 67]);
  });
  test('range edges are the lowest and highest sustained notes', () => {
    const sig = S.concat(S.fade(S.voice(S.hz(45), 1, {})), S.silence(0.2), S.fade(S.voice(S.hz(60), 1, {})), S.silence(0.2), S.fade(S.voice(S.hz(72), 1, {})));
    const e = rangeEdges(frames(sig))!;
    expect(e.lowest).toBe(45); expect(e.highest).toBe(72);
  });
  test('comfortable range is the longest run of matched probes and is narrower than the extremes', () => {
    const probes = [45, 47, 49, 51, 53, 55, 57, 59, 61, 63, 65, 67, 69].map((m) => ({ midi: m, matched: m >= 49 && m <= 65, meanCents: 5, stdCents: 10, reliable: true }));
    expect(comfortableRange(probes)).toEqual({ low: 49, high: 65 });
    // unreliable probes never count as comfortable
    const unreliable = probes.map((p) => ({ ...p, reliable: false }));
    expect(comfortableRange(unreliable)).toBeNull();
    // one noisy reading in the middle does not split the range
    const gap = probes.map((p) => (p.midi === 57 ? { ...p, matched: false } : p));
    expect(comfortableRange(gap)).toEqual({ low: 49, high: 65 });
  });
  test('voice type is only a hint by tessitura', () => {
    expect(voiceTypeHint(45, 67).name).toBe('Baritone');
    expect(voiceTypeHint(60, 84).name).toBe('Soprano');
  });
});

describe('tuner on real signals', () => {
  const run = (sig: Float32Array, tuner: Tuner) => {
    const pipe = new MicPipeline({ window: 4096, minHz: 60, maxHz: 1400 });
    const outs: ReturnType<Tuner['update']>[] = [];
    pipe.onFrame = (f: Frame) => outs.push(tuner.update(f));
    S.feed(pipe, sig);
    return outs;
  };
  test.each([[0, 40], [1, 45], [2, 50], [3, 55], [4, 59], [5, 64]])('standard tuning: string %i (MIDI %i) is identified and in tune', (idx, m) => {
    const outs = run(S.pluckedString(S.hz(m), 2), new Tuner({ tuning: TUNINGS[0], mode: 'string' }));
    const last = outs.filter((o) => o.status !== 'idle' && o.status !== 'listening').slice(-5);
    expect(last.length).toBeGreaterThan(0);
    last.forEach((o) => { expect(o.string).toBe(idx); expect(Math.abs(o.cents!)).toBeLessThan(5); });
    expect(outs.some((o) => o.locked)).toBe(true);
  });
  test('a string 25 cents flat reads flat by ~25¢ and says tune up; sharp says tune down', () => {
    const flat = run(S.pluckedString(S.hz(55) * Math.pow(2, -25 / 1200), 2), new Tuner({ tuning: TUNINGS[0], mode: 'string' }));
    const f = flat[flat.length - 4];
    expect(f.status).toBe('flat'); expect(f.cents!).toBeLessThan(-20); expect(f.cents!).toBeGreaterThan(-30); expect(f.message).toBe('Tune up');
    const sharp = run(S.pluckedString(S.hz(55) * Math.pow(2, 30 / 1200), 2), new Tuner({ tuning: TUNINGS[0], mode: 'string' }));
    expect(sharp[sharp.length - 4].status).toBe('sharp');
    expect(sharp[sharp.length - 4].message).toBe('Tune down');
  });
  test('alternate tunings and chromatic mode', () => {
    const dropD = run(S.pluckedString(S.hz(38), 2), new Tuner({ tuning: TUNINGS.find((t) => t.id === 'dropD')!, mode: 'string' }));
    expect(dropD[dropD.length - 4].string).toBe(0);
    const chrom = run(S.voice(S.hz(61), 1.5, {}), new Tuner({ tuning: TUNINGS[0], mode: 'chromatic' }));
    expect(chrom[chrom.length - 3].note).toBe('C♯4');
  });
  test('silence and noise never show a note; noise says so honestly', () => {
    for (const sig of [S.silence(1.5), S.whiteNoise(1.5, 0.3), S.pinkNoise(1.5, 0.2)]) {
      const outs = run(sig, new Tuner({ tuning: TUNINGS[0], mode: 'string' }));
      outs.forEach((o) => { expect(o.cents).toBeNull(); expect(o.note).toBeNull(); expect(o.locked).toBe(false); });
    }
  });
  test('a pitch that matches no string is reported, not forced onto the nearest one', () => {
    expect(nearestString(52 + 0.0, TUNINGS[0], 350)).not.toBeNull();
    expect(nearestString(100, TUNINGS[0], 350)).toBeNull();
  });
});
