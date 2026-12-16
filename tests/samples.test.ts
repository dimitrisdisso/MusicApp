import { scheduleEvents } from '@/audio/synth';
import { loadBanks } from '@/audio/samples';
import { chosenIntervals } from '@/exercises/ear';
import { INTERVALS } from '@/music/theory';
import { getExercise } from '@/exercises/library';
import { buildSession } from '@/exercises/library';

function fakeCtx() {
  const made = { osc: 0, src: 0, rates: [] as number[] };
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = (extra = {}) => ({ connect() {}, start() {}, stop() {}, gain: param(), frequency: param(), Q: param(), ...extra });
  const ctx: any = {
    sampleRate: 44100,
    createGain: () => node(), createBiquadFilter: () => node(),
    createOscillator: () => { made.osc++; return node(); },
    createBufferSource: () => { made.src++; const n: any = node({ playbackRate: param() }); return n; },
    createBuffer: () => ({ copyToChannel() {} }),
  };
  return { ctx, made };
}

describe('sampled voices', () => {
  const voices = ['piano', 'pluck', 'tone', 'soft', 'glide', 'bass', 'organ', 'pad'] as const;
  test('without samples loaded the synth still sounds (fallback)', () => {
    const { ctx, made } = fakeCtx();
    scheduleEvents(ctx, ctx.createGain(), voices.map((v) => ({ t: 0, dur: 1, voice: v, midi: 60, toMidi: 64 })), 0);
    expect(made.osc).toBeGreaterThan(0);
  });
  test('with samples loaded every note voice is played from a recording, with no oscillators', async () => {
    const { ctx, made } = fakeCtx();
    await loadBanks(ctx, async () => ({ fake: true }));
    scheduleEvents(ctx, ctx.createGain(), voices.map((v) => ({ t: 0, dur: 1, voice: v, midi: 55, toMidi: 59 })), 0);
    expect(made.osc).toBe(0);
    expect(made.src).toBe(voices.length);
  });
});

describe('ear training interval choice', () => {
  const level = INTERVALS.filter((i) => [2, 4, 5, 7, 12].includes(i.semis));
  test('no choice keeps the level set', () => expect(chosenIntervals(level, undefined)).toBe(level));
  test('chosen intervals replace the level set, even ones the level would not include', () => expect(chosenIntervals(level, [4, 5, 7, 3]).map((i) => i.semis).sort()).toEqual([3, 4, 5, 7]));
  test('choice with little overlap uses the chosen intervals', () => expect(chosenIntervals(level, [3, 6]).map((i) => i.semis).sort()).toEqual([3, 6]));
  test('exercises only ask the chosen intervals', () => {
    const ex = getExercise('ea-int-3')!;
    for (let seed = 1; seed < 6; seed++) {
      const s: any = buildSession(ex, seed, { voiceCentre: 60, intervals: [4, 5] });
      const names = new Set<string>(); s.questions.forEach((q: any) => q.options.forEach((o: string) => names.add(o)));
      expect([...names].sort()).toEqual(['Major 3rd', 'Perfect 4th']);
      s.questions.forEach((q: any) => expect(['Major 3rd', 'Perfect 4th']).toContain(q.options[q.answer]));
    }
  });
});
