import { Sequencer, Chunk } from '@/audio/sequencer';
import { metronomeBar, defaultConfig, defaultAccents, TIME_SIGNATURES } from '@/music/metronome';
import { DRUM_PRESETS, drumBar, toggleCell, reshape, LANES } from '@/music/drums';
import { TapTempo } from '@/dsp/tempo';
import type { AudioEvent } from '@/audio/types';

/** Fake audio hardware: a controllable clock that records what was scheduled and when. */
function fakeEngine() {
  let t = 0;
  const scheduled: { at: number; events: AudioEvent[]; stopped: boolean }[] = [];
  return {
    advance: (dt: number) => { t += dt; },
    scheduled,
    engine: {
      clock: () => t,
      clockToPerf: (s: number) => s * 1000,
      playAt: (events: AudioEvent[], at: number) => { const rec = { at, events, stopped: false }; scheduled.push(rec); return { startPerf: at * 1000, stop: () => { rec.stopped = true; } }; },
    },
  };
}

describe('Sequencer (look-ahead scheduler)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('chunks are scheduled gap-free and sample-accurately regardless of timer jitter', () => {
    const f = fakeEngine();
    const bar = (): Chunk => ({ events: [{ t: 0, dur: 0.05, voice: 'click' }], length: 0.5 });
    const seq = new Sequencer(f.engine as any, bar, { now: () => 0 });
    seq.start(0.1);
    // simulate uneven timer wakeups (jitter up to 90 ms, never beyond the 150 ms look-ahead)
    for (const dt of [0.025, 0.09, 0.025, 0.06, 0.025, 0.08, 0.025, 0.09, 0.025, 0.025]) { f.advance(dt); jest.advanceTimersByTime(25); }
    const ats = f.scheduled.map((s) => s.at);
    expect(ats.length).toBeGreaterThanOrEqual(2);
    ats.forEach((a, i) => expect(a).toBeCloseTo(0.1 + i * 0.5, 9));
    seq.stop();
  });

  test('never schedules more than the look-ahead window ahead (so tempo edits apply quickly)', () => {
    const f = fakeEngine();
    const seq = new Sequencer(f.engine as any, () => ({ events: [], length: 0.25 }), { lookahead: 0.15, now: () => 0 });
    let provided = 0;
    const seq2 = new Sequencer(f.engine as any, () => { provided++; return { events: [{ t: 0, dur: 0.01, voice: 'click' }], length: 0.25 }; }, { lookahead: 0.15, now: () => 0 });
    seq.stop();
    seq2.start(0);
    jest.advanceTimersByTime(100);
    expect(provided).toBeLessThanOrEqual(2); // 0 and (maybe) 0.25 is beyond 0.15 → only the first chunk
    seq2.stop();
  });

  test('changing tempo mid-run takes effect on the next bar and stays continuous', () => {
    const f = fakeEngine();
    const cfg = defaultConfig();
    cfg.bpm = 120;
    const seq = new Sequencer(f.engine as any, () => ({ events: metronomeBar(cfg).events, length: metronomeBar(cfg).length }), { now: () => 0 });
    seq.start(0);
    const run = (secs: number) => { for (let i = 0; i < secs * 40; i++) { f.advance(0.025); jest.advanceTimersByTime(25); } };
    run(2.1);
    cfg.bpm = 60;
    run(9);
    const at = f.scheduled.map((s) => s.at);
    const gaps = at.slice(1).map((a, i) => a - at[i]);
    expect(gaps[0]).toBeCloseTo(2, 6); // 4 beats @120
    expect(gaps).toContain(4); // 4 beats @60 appears after the change
    gaps.forEach((g) => expect([2, 4]).toContain(Math.round(g * 1e6) / 1e6));
    seq.stop();
  });

  test('stop() cancels pending audio and UI marks', () => {
    const f = fakeEngine();
    const marks: any[] = [];
    const seq = new Sequencer(f.engine as any, () => ({ events: [{ t: 0, dur: 0.1, voice: 'click' }], length: 1, marks: [{ t: 0.5, data: 'x' }] }), { onMark: (d) => marks.push(d), now: () => 0 });
    seq.start(0);
    seq.stop();
    jest.advanceTimersByTime(2000);
    expect(marks).toHaveLength(0);
    expect(f.scheduled.every((s) => s.stopped)).toBe(true);
    expect(seq.running).toBe(false);
  });

  test('UI marks fire at the perf time they are audible, not before', () => {
    const f = fakeEngine();
    let perfNow = 0;
    const marks: [any, number][] = [];
    const seq = new Sequencer(f.engine as any, () => ({ events: [{ t: 0, dur: 0.1, voice: 'click' }], length: 1, marks: [{ t: 0, data: 'beat' }] }), { onMark: (d, p) => marks.push([d, p]), now: () => perfNow });
    seq.start(0.1);
    jest.advanceTimersByTime(50);
    expect(marks).toHaveLength(0);
    perfNow = 100; jest.advanceTimersByTime(100);
    expect(marks[0]).toEqual(['beat', 100]);
    seq.stop();
  });
});

describe('metronome bars', () => {
  test('4/4 at 120: 4 clicks 0.5 s apart, accent on 1, bar = 2 s', () => {
    const c = defaultConfig(); c.bpm = 120;
    const b = metronomeBar(c);
    expect(b.length).toBeCloseTo(2);
    expect(b.events.map((e) => e.t)).toEqual([0, 0.5, 1, 1.5]);
    expect(b.events[0].voice).toBe('accent');
    expect(b.events.slice(1).every((e) => e.voice === 'click')).toBe(true);
  });
  test.each([[1, 4], [2, 8], [3, 12], [4, 16]])('subdivision %i gives %i clicks per 4/4 bar, evenly spaced', (sub, n) => {
    const c = defaultConfig(); c.bpm = 60; c.subdiv = sub as any;
    const b = metronomeBar(c);
    expect(b.events).toHaveLength(n);
    const ts = b.events.map((e) => e.t).sort((a, b) => a - b);
    ts.slice(1).forEach((t, i) => expect(t - ts[i]).toBeCloseTo(1 / sub, 9));
  });
  test('muted beats are silent, soft beats are quieter', () => {
    const c = defaultConfig();
    c.accents = ['accent', 'mute', 'soft', 'normal'];
    const b = metronomeBar(c);
    expect(b.events).toHaveLength(3);
    expect(b.events[1].gain!).toBeLessThan(b.events[2].gain!);
  });
  test('6/8 groups as 3+3 and 7/8 as 2+2+3', () => {
    expect(defaultAccents(6, 8)).toEqual(['accent', 'soft', 'soft', 'normal', 'soft', 'soft']);
    expect(defaultAccents(7, 8)).toEqual(['accent', 'soft', 'normal', 'soft', 'normal', 'soft', 'soft']);
    expect(defaultAccents(4, 4)).toEqual(['accent', 'normal', 'normal', 'normal']);
  });
  test('every offered time signature yields a bar of beats × beat-length', () => {
    for (const ts of TIME_SIGNATURES) {
      const c = defaultConfig(); c.bpm = 90; c.beats = ts.beats; c.unit = ts.unit; c.accents = defaultAccents(ts.beats, ts.unit);
      expect(metronomeBar(c).length).toBeCloseTo((60 / 90) * ts.beats);
      expect(metronomeBar(c).events).toHaveLength(ts.beats);
    }
  });
});

describe('tap tempo', () => {
  test('converges to the tapped tempo and ignores a stumble', () => {
    const t = new TapTempo();
    let r: any;
    [0, 500, 1000, 1500, 2000].forEach((x) => (r = t.tap(x)));
    expect(r.bpm).toBe(120);
    r = t.tap(2900); // late tap
    r = t.tap(3000);
    expect(Math.abs(r.bpm - 120)).toBeLessThan(8);
  });
  test('needs two taps; resets after a pause', () => {
    const t = new TapTempo();
    expect(t.tap(0).bpm).toBeNull();
    expect(t.tap(600).bpm).toBe(100);
    t.tap(600 + 5000);
    expect(t.tap(5600 + 1000).bpm).toBe(60);
  });
  test('jittery human taps stay within 3 BPM', () => {
    const t = new TapTempo();
    let r: any, x = 0;
    for (let i = 0; i < 8; i++) { x += 461.5 + ((i * 37) % 21) - 10; r = t.tap(x); }
    expect(Math.abs(r.bpm - 130)).toBeLessThan(3);
  });
});

describe('drum machine', () => {
  test('every preset is internally consistent and plays', () => {
    for (const p of DRUM_PRESETS) {
      expect(p.steps).toBe(p.perBeat * p.beats);
      for (const l of LANES) if (p.lanes[l]) expect(p.lanes[l]).toHaveLength(p.steps);
      const bar = drumBar(p, p.defaultBpm);
      expect(bar.events.length).toBeGreaterThan(3);
      expect(bar.length).toBeCloseTo((60 / p.defaultBpm) * p.beats);
      expect(bar.events.every((e) => e.t >= 0 && e.t < bar.length)).toBe(true);
    }
  });
  test('rock beat: kick on 1 & 3, snare on 2 & 4 at 120 BPM', () => {
    const rock = DRUM_PRESETS.find((p) => p.id === 'rock8')!;
    const b = drumBar(rock, 120);
    const at = (v: string) => b.events.filter((e) => e.voice === v).map((e) => +e.t.toFixed(3));
    expect(at('snare')).toEqual([0.5, 1.5]);
    expect(at('kick')).toContain(0);
    expect(at('kick')).toContain(1);
  });
  test('tempo scales timing exactly', () => {
    const p = DRUM_PRESETS[0];
    const a = drumBar(p, 60), b = drumBar(p, 120);
    expect(a.length).toBeCloseTo(2 * b.length);
    a.events.forEach((e, i) => expect(e.t).toBeCloseTo(2 * b.events[i].t, 9));
  });
  test('swing delays only off-beat steps', () => {
    const p = { ...DRUM_PRESETS.find((x) => x.id === 'hiphop')!, swing: 0.5 };
    const straight = drumBar({ ...p, swing: 0 }, 90), sw = drumBar(p, 90);
    const hs = (b: any) => b.events.filter((e: any) => e.voice === 'hat').map((e: any) => e.t);
    hs(sw).forEach((t: number, i: number) => expect(t).toBeGreaterThanOrEqual(hs(straight)[i] - 1e-9));
    expect(hs(sw)[0]).toBe(hs(straight)[0]);
  });
  test('toggling a cell cycles off → full → ghost → off, and does not mutate the preset', () => {
    const p = DRUM_PRESETS[0];
    const before = JSON.stringify(p);
    let q = toggleCell(p, 'clap', 3);
    expect(q.lanes.clap![3]).toBe(1);
    q = toggleCell(q, 'clap', 3); expect(q.lanes.clap![3]).toBe(0.5);
    q = toggleCell(q, 'clap', 3); expect(q.lanes.clap![3]).toBe(0);
    expect(JSON.stringify(p)).toBe(before);
  });
  test('mute and lane gain are honoured; reshape changes the grid', () => {
    const p = DRUM_PRESETS[1];
    expect(drumBar(p, 100, { mute: { kick: true } }).events.some((e) => e.voice === 'kick')).toBe(false);
    const loud = drumBar(p, 100).events.find((e) => e.voice === 'snare')!.gain!;
    const soft = drumBar(p, 100, { gains: { snare: 0.5 } }).events.find((e) => e.voice === 'snare')!.gain!;
    expect(soft).toBeCloseTo(loud / 2);
    const r = reshape(p, 3, 4);
    expect(r.steps).toBe(12);
    expect(r.lanes.kick).toHaveLength(12);
  });
});
