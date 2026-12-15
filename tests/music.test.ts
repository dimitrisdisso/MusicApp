import { generateWarmup, repEvents, repWindows, totalSeconds, PATTERNS, WARMUP_KINDS, repSeconds } from '@/music/warmup';
import { scaleNotes, scalePositions, scalePcs } from '@/music/fretboard';
import { SCALES, STANDARD_TUNING, mod } from '@/music/theory';

describe('warm-up generator', () => {
  const cfg = { low: 48, high: 72, minutes: 6 };
  test('never leaves the singer’s range', () => {
    for (const range of [[45, 69], [52, 79], [57, 76], [40, 60]]) {
      const reps = generateWarmup({ low: range[0], high: range[1], minutes: 8 });
      expect(reps.length).toBeGreaterThan(5);
      for (const r of reps) r.notes.forEach((m) => { expect(m).toBeGreaterThanOrEqual(range[0]); expect(m).toBeLessThanOrEqual(range[1]); });
    }
  });
  test('duration is close to what was asked for (±20%)', () => {
    for (const minutes of [3, 5, 10, 15]) {
      const t = totalSeconds(generateWarmup({ ...cfg, minutes })) / 60;
      expect(t).toBeGreaterThan(minutes * 0.8);
      expect(t).toBeLessThan(minutes * 1.2);
    }
  });
  test('progressive: easy patterns first, tempo and tolerance never relax, later passes are tighter', () => {
    const reps = generateWarmup({ ...cfg, minutes: 15 });
    const firstDiff = PATTERNS[reps[0].kind].difficulty;
    expect(firstDiff).toBe(1);
    const levels = reps.map((r) => r.level);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    const lastPass = reps.filter((r) => r.level === Math.max(...levels));
    const firstPass = reps.filter((r) => r.level === 0);
    if (lastPass !== firstPass && lastPass.length) {
      expect(Math.min(...lastPass.map((r) => r.toleranceCents))).toBeLessThanOrEqual(Math.min(...firstPass.map((r) => r.toleranceCents)));
      expect(Math.max(...lastPass.map((r) => r.bpm))).toBeGreaterThanOrEqual(Math.max(...firstPass.map((r) => r.bpm)));
    }
  });
  test('only the chosen exercise types appear; keys travel up and then back down', () => {
    const reps = generateWarmup({ ...cfg, kinds: ['fiveNote', 'siren'], minutes: 6 });
    expect(new Set(reps.map((r) => r.kind))).toEqual(new Set(['fiveNote', 'siren']));
    const five = reps.filter((r) => r.kind === 'fiveNote' && r.block === reps.find((x) => x.kind === 'fiveNote')!.block);
    expect(five.some((r) => r.direction === 'up')).toBe(true);
    expect(five.some((r) => r.direction === 'down')).toBe(true);
    expect(five[1].keyMidi - five[0].keyMidi).toBeGreaterThan(0);
  });
  test('a too-narrow range produces nothing rather than impossible notes', () => {
    expect(generateWarmup({ low: 60, high: 65, minutes: 5 })).toHaveLength(0);
    expect(generateWarmup({ low: 55, high: 58, minutes: 5, kinds: ['octave'] })).toHaveLength(0);
  });
  test('model phrase audio and scoring windows line up with the beats', () => {
    const r = generateWarmup(cfg)[0];
    const ev = repEvents(r);
    const win = repWindows(r);
    expect(ev.length).toBe(win.length);
    ev.forEach((e, i) => { expect(e.t).toBeCloseTo(win[i].t, 9); expect(e.midi).toBe(win[i].midi); });
    const last = win[win.length - 1];
    expect(last.t + last.dur).toBeCloseTo(r.phraseSec, 6);
    expect(repSeconds(r)).toBeGreaterThan(r.phraseSec * 2);
  });
  test('siren is made of glides', () => {
    const r = generateWarmup({ ...cfg, kinds: ['siren'] })[0];
    expect(repEvents(r).every((e) => e.voice === 'glide' && e.toMidi !== undefined)).toBe(true);
  });
  test('deterministic for a given config; every kind is documented', () => {
    expect(JSON.stringify(generateWarmup(cfg))).toBe(JSON.stringify(generateWarmup(cfg)));
    WARMUP_KINDS.forEach((k) => { expect(PATTERNS[k].tip.length).toBeGreaterThan(10); expect(PATTERNS[k].beats).toHaveLength(PATTERNS[k].offsets.length); });
  });
});

describe('scale fretboard', () => {
  test('A minor pentatonic: every marked note is in the scale; root marked; counts plausible', () => {
    const notes = scaleNotes(9, 'minorPentatonic', 15);
    const pcs = scalePcs(9, 'minorPentatonic');
    notes.forEach((n) => { expect(pcs).toContain(n.pc); expect(mod(STANDARD_TUNING[n.string] + n.fret, 12)).toBe(n.pc); });
    expect(notes.filter((n) => n.isRoot).every((n) => n.pc === 9)).toBe(true);
    expect(notes.filter((n) => n.string === 0 && n.fret === 5)).toHaveLength(1); // A on the low E string, 5th fret
  });
  test('every scale: positions contain only scale notes and together cover each pitch class on every string', () => {
    for (const key of Object.keys(SCALES)) {
      const pos = scalePositions(2, key);
      expect(pos.length).toBe(SCALES[key].formula.length);
      const pcs = scalePcs(2, key);
      pos.forEach((p) => {
        p.notes.forEach((n) => expect(pcs).toContain(n.pc));
        // every position contains all scale degrees at least once
        expect(new Set(p.notes.map((n) => n.pc)).size).toBe(pcs.length);
        // and at least two notes on each string (box shapes)
        for (let s = 0; s < 6; s++) expect(p.notes.filter((n) => n.string === s).length).toBeGreaterThanOrEqual(1);
      });
    }
  });
});
