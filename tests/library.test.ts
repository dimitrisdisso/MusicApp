import { LIBRARY, buildSession, libraryStats, getExercise, trimSession } from '../src/exercises/library';
import { DISCIPLINES, SKILLS, Session } from '../src/exercises/types';
import { ASSESSMENTS, placementFrom } from '../src/exercises/assessments';
import { evaluateRules } from '../src/exercises/composeLogic';
import { countSyllables, rhymes, schemeScore, countLineSyllables } from '../src/music/lyrics';
import { fretMidi } from '../src/music/theory';

const SEEDS = Array.from({ length: 25 }, (_, i) => 1000 + i * 7919);

function validate(id: string, s: Session) {
  switch (s.type) {
    case 'quiz':
      expect(s.questions.length).toBeGreaterThanOrEqual(5);
      s.questions.forEach((q) => {
        expect(q.prompt.length).toBeGreaterThan(3);
        if (q.kind === 'choice') {
          expect(q.options.length).toBeGreaterThanOrEqual(2);
          expect(new Set(q.options).size).toBe(q.options.length);
          expect(q.answer).toBeGreaterThanOrEqual(0);
          expect(q.answer).toBeLessThan(q.options.length);
        } else {
          expect(q.answer.length).toBeGreaterThan(1);
          q.answer.forEach((a) => expect(a).toBeLessThan(q.options.length));
        }
        (q.audio ?? []).forEach((e) => { expect(e.t).toBeGreaterThanOrEqual(0); expect(e.dur).toBeGreaterThan(0); if (e.midi !== undefined) expect(e.midi).toBeGreaterThan(20); });
      });
      break;
    case 'build':
      s.tasks.forEach((t) => {
        expect(t.answerPcs.length).toBeGreaterThanOrEqual(2);
        expect(t.to).toBeGreaterThan(t.from);
        (t.locked ?? []).forEach((m) => { expect(m).toBeGreaterThanOrEqual(t.from); expect(m).toBeLessThanOrEqual(t.to); });
        expect(t.audio?.length ?? 0).toBeGreaterThan(0);
      });
      break;
    case 'pitch':
      expect(s.steps.length).toBeGreaterThanOrEqual(2);
      s.steps.forEach((st) => {
        expect(st.ms).toBeGreaterThanOrEqual(250);
        if (s.instrument === 'guitar' && st.kind !== 'chord') {
          expect(st.midi).toBeGreaterThanOrEqual(40);
          st.fret?.forEach((f) => { expect(f.fret).toBeGreaterThanOrEqual(0); expect(f.fret).toBeLessThanOrEqual(17); });
          if (st.fret && st.kind === 'hold') expect(fretMidi(st.fret[0].string, st.fret[0].fret)).toBe(st.midi);
        }
        if (st.kind === 'bend') expect(st.semis).toBeGreaterThan(0);
        if (st.kind === 'vibrato') expect(st.vib).toBeTruthy();
        if (st.kind === 'chord') { expect(st.pcs!.length).toBeGreaterThanOrEqual(3); expect(st.shape).toBeTruthy(); }
        if (st.kind === 'glide') expect(st.toMidi).toBeDefined();
      });
      if (s.paced) s.steps.forEach((st) => expect(st.beats).toBeGreaterThan(0));
      break;
    case 'tap':
      expect(s.user.length).toBeGreaterThan(0);
      s.user.forEach((b) => { expect(b).toBeGreaterThanOrEqual(0); expect(b).toBeLessThan(s.beatsPerBar); });
      expect(s.bpm).toBeGreaterThan(40);
      if (s.click === false) expect(s.guide?.length).toBeGreaterThan(0);
      break;
    case 'breath':
      expect(s.targetSec).toBeGreaterThan(5);
      break;
    case 'range':
      break;
    case 'compose': {
      expect(s.brief.length).toBeGreaterThan(20);
      expect(s.spec.rules.length).toBeGreaterThanOrEqual(2);
      if (s.spec.tool === 'progression') s.spec.sections.forEach((sec) => { expect(sec.slots).toBeGreaterThan(0); expect(sec.palette.length).toBeGreaterThan(2); });
      break;
    }
  }
}

describe('exercise library', () => {
  test('ids unique, metadata complete', () => {
    const ids = LIBRARY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of LIBRARY) {
      expect(e.title.length).toBeGreaterThan(3);
      expect(e.instructions.length).toBeGreaterThan(0);
      expect(SKILLS[e.discipline].some((s) => s.id === e.skill)).toBe(true);
      expect(e.minutes).toBeGreaterThan(0);
    }
  });

  test('depth: every discipline has all three levels and enough material', () => {
    const st = libraryStats();
    for (const d of DISCIPLINES) {
      for (const l of [1, 2, 3] as const) expect(st[d][l]).toBeGreaterThanOrEqual(3);
      expect(LIBRARY.filter((e) => e.discipline === d).length).toBeGreaterThanOrEqual(12);
    }
    // eslint-disable-next-line no-console
    console.log('library:', LIBRARY.length, 'exercises', JSON.stringify(st));
  });

  test('every skill of every discipline is trained by at least one exercise', () => {
    for (const d of DISCIPLINES) for (const sk of SKILLS[d]) expect(LIBRARY.some((e) => e.discipline === d && e.skill === sk.id)).toBe(true);
  });

  test.each(LIBRARY.map((e) => [e.id, e] as const))('%s builds valid sessions for 25 seeds', (_id, ex) => {
    for (const seed of SEEDS) {
      const s = buildSession(ex, seed, { voiceCentre: 55 + (seed % 12) });
      validate(ex.id, s);
    }
  });

  test('sessions are deterministic per seed and vary across seeds', () => {
    const ex = getExercise('ea-int-1')!;
    expect(JSON.stringify(buildSession(ex, 5))).toBe(JSON.stringify(buildSession(ex, 5)));
    expect(JSON.stringify(buildSession(ex, 5))).not.toBe(JSON.stringify(buildSession(ex, 6)));
  });
});

describe('assessments', () => {
  test('stages reference real exercises at the matching level and build', () => {
    for (const d of DISCIPLINES) {
      const a = ASSESSMENTS[d];
      expect(a.stages).toHaveLength(3);
      a.stages.forEach((st) => {
        const ex = getExercise(st.exerciseId);
        expect(ex).toBeDefined();
        expect(ex!.discipline).toBe(d);
        expect(ex!.level).toBe(st.level);
        validate(ex!.id, trimSession(buildSession(ex!, 1), st.items));
      });
      if (a.calibration) expect(getExercise(a.calibration.exerciseId)).toBeDefined();
    }
  });
  test('placement', () => {
    expect(placementFrom([40, 0, 0]).level).toBe(1);
    expect(placementFrom([80, 50, 20]).level).toBe(2);
    expect(placementFrom([95, 80, 60]).level).toBe(3);
    expect(placementFrom([95, 80, null]).rating).toBeGreaterThan(40);
    expect(placementFrom([null, null, null]).rating).toBe(0);
  });
});

describe('songwriting rules', () => {
  const get = (id: string) => (buildSession(getExercise(id)!, 3) as any).spec;
  test('progression rules grade good vs bad answers', () => {
    const spec = get('sw-prog-1');
    expect(evaluateRules(spec.rules, [['I', 'vi', 'IV', 'V']]).score).toBe(100);
    expect(evaluateRules(spec.rules, [['ii', 'ii', 'ii', 'iii']]).score).toBeLessThan(50);
    expect(evaluateRules(spec.rules, [['I', null, null, null]]).score).toBeLessThan(70);
  });
  test('jazz turnaround', () => {
    const spec = get('sw-prog-3');
    expect(evaluateRules(spec.rules, [['ii7', 'V7', 'Imaj7', 'vi7']]).score).toBe(100);
    expect(evaluateRules(spec.rules, [['I', 'IV', 'V', 'I']]).score).toBeLessThanOrEqual(40);
  });
  test('secondary dominant & borrowed rules', () => {
    expect(evaluateRules(get('sw-harm-3').rules, [['I', 'V7/V', 'V', 'vi', 'I']]).score).toBe(100);
    expect(evaluateRules(get('sw-harm-2').rules, [['I', 'bVII', 'IV', 'I']]).score).toBe(100);
    expect(evaluateRules(get('sw-harm-2').rules, [['I', 'iv', 'bVII', 'I']]).score).toBeLessThan(100);
  });
  test('dev & bridge rules', () => {
    expect(evaluateRules(get('sw-dev-2').rules, [['I', 'vi', 'ii', 'V'], ['IV', 'V', 'iii', 'I']]).score).toBeGreaterThanOrEqual(80);
    expect(evaluateRules(get('sw-bridge-2').rules, [['I', 'vi', 'IV', 'V'], ['ii', 'iii', 'IV', 'V']]).score).toBe(100);
  });
  test('melody rules', () => {
    const spec = get('sw-mel-1');
    const input = { notes: [0, 2, 4, null, 4, 3, 2, 1, 2, 4, 3, 2, 0, 2, 4, 5], chordsDegrees: [[0, 2, 4], [4, 6, 1], [5, 0, 2], [3, 5, 0]], stepsPerBar: 4 };
    const r = evaluateRules(spec.rules, input);
    expect(r.results.find((x) => x.id === 'count')!.ok).toBe(true);
    expect(evaluateRules(spec.rules, { ...input, notes: Array(16).fill(null) }).score).toBe(0);
  });
  test('structure rules', () => {
    const spec = get('sw-struct-2');
    const good = ['Intro', 'Verse', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus', 'Outro'];
    expect(evaluateRules(spec.rules, good).results.find((x) => x.id === 'bridge')!.ok).toBe(true);
    expect(evaluateRules(spec.rules, Array(9).fill('Verse')).score).toBeLessThan(60);
  });
});

describe('lyrics heuristics', () => {
  test('syllables', () => {
    expect(countSyllables('light')).toBe(1);
    expect(countSyllables('highway')).toBe(2);
    expect(countSyllables('beautiful')).toBe(3);
    expect(countSyllables('love')).toBe(1);
    expect(countSyllables('walked')).toBe(1);
    expect(countSyllables('remember')).toBe(3);
    expect(countLineSyllables('The lights go down along the road')).toBe(8);
  });
  test('rhymes', () => {
    expect(rhymes('night', 'light')).toBe(true);
    expect(rhymes('rain', 'again')).toBe(true);
    expect(rhymes('road', 'home')).toBe(false);
    expect(rhymes('love', 'love')).toBe(false);
    expect(schemeScore(['a night', 'b road', 'c light', 'd load'], 'ABAB')).toBe(1);
    expect(schemeScore(['a night', 'b road', 'c home', 'd tree'], 'ABAB')).toBe(0.0);
  });
});
