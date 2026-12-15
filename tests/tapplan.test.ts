import { buildTapTimeline } from '../src/engine/tapPlan';
import { getExercise, buildSession } from '../src/exercises/library';
import type { TapSession } from '../src/exercises/types';

const base: TapSession = { type: 'tap', bpm: 120, beatsPerBar: 4, bars: 2, rounds: 2, user: [0, 1, 2, 3], gridDiv: 1, input: 'tap', tolMs: 100, click: true };

describe('tap timeline', () => {
  test('count-in + scored bars', () => {
    const t = buildTapTimeline(base);
    expect(t.bars.filter((b) => b.kind === 'count')).toHaveLength(1);
    expect(t.bars.filter((b) => b.kind === 'user')).toHaveLength(4);
    expect(t.expected).toHaveLength(16);
    expect(t.expected[0].sec).toBeCloseTo(2.0); // after one 4-beat count-in at 120 bpm
    expect(t.totalSec).toBeCloseTo(2 + 4 * 2);
    expect(t.audio.filter((e) => e.voice === 'accent')).toHaveLength(5);
  });
  test('echo adds demo bars with the pattern as tones', () => {
    const t = buildTapTimeline({ ...base, echo: true, user: [0, 1.5] });
    expect(t.bars.filter((b) => b.kind === 'demo')).toHaveLength(4);
    expect(t.audio.filter((e) => e.voice === 'tone')).toHaveLength(2 * 2 * 2);
    expect(t.expected.length).toBe(2 * 2 * 2);
  });
  test('click drops out from silentFromBar', () => {
    const t = buildTapTimeline({ ...base, bars: 4, rounds: 1, silentFromBar: 1 });
    const users = t.bars.filter((b) => b.kind === 'user');
    expect(users.map((b) => b.clickOn)).toEqual([true, false, false, false]);
    expect(t.audio.filter((e) => e.voice === 'accent' || e.voice === 'click')).toHaveLength(4 + 4);
  });
  test('tempo ladder raises bpm each round', () => {
    const t = buildTapTimeline({ ...base, bpmStep: 10, rounds: 3 });
    expect([...new Set(t.bars.filter((b) => b.kind === 'user').map((b) => b.bpm))]).toEqual([120, 130, 140]);
  });
  test('polyrhythm: guide layer sounds, no beat click inside scored bars', () => {
    const ex = getExercise('rh-poly-2')!;
    const s = buildSession(ex, 1) as TapSession;
    const t = buildTapTimeline(s);
    const firstUser = t.bars.find((b) => b.kind === 'user')!;
    const inBar = t.audio.filter((e) => e.t >= firstUser.startSec && e.t < firstUser.startSec + firstUser.barSec);
    expect(inBar.filter((e) => e.voice === 'accent' || e.voice === 'click')).toHaveLength(0);
    expect(inBar.filter((e) => e.voice === 'tone')).toHaveLength(2);
    // user plays 3 evenly spaced hits: 4/3 beat spacing
    const exp = t.expected.filter((x) => x.round === 0 && x.bar === 0).map((x) => x.sec);
    expect(exp[1] - exp[0]).toBeCloseTo(exp[2] - exp[1], 5);
  });
  test('every rhythm and mic-timing exercise yields a non-empty timeline', () => {
    for (const id of ['rh-beat-1', 'rh-sub-3', 'rh-echo-2', 'rh-tempo-3', 'gt-pick-2', 'gt-speed-3', 'gt-time-3']) {
      const s = buildSession(getExercise(id)!, 9) as TapSession;
      const t = buildTapTimeline(s);
      expect(t.expected.length).toBeGreaterThan(0);
      expect(t.totalSec).toBeGreaterThan(5);
    }
  });
});
