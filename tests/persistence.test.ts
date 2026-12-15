import { DatabaseSync } from 'node:sqlite';
import { SqlRepo, SqlDriver } from '../src/db/sqlRepo';
import { MemoryRepo } from '../src/db/memoryRepo';
import type { Repo, Attempt } from '../src/db/types';
import { allStats, disciplineStat, streak, weekMinutes, DAY, dayKey } from '../src/engine/progress';
import { buildPlan, planProgress } from '../src/engine/plan';
import { LIBRARY, getExercise } from '../src/exercises/library';
import { DISCIPLINES } from '../src/exercises/types';

function sqlite(): SqlRepo {
  const db = new DatabaseSync(':memory:');
  const driver: SqlDriver = {
    exec: async (sql) => { db.exec(sql); },
    run: async (sql, p = []) => { const r = db.prepare(sql).run(...p); return { lastId: Number(r.lastInsertRowid) }; },
    all: async (sql, p = []) => db.prepare(sql).all(...p) as any[],
  };
  return new SqlRepo(driver);
}
const mem = () => { const m = new Map<string, string>(); return new MemoryRepo({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }); };

const NOW = new Date(2026, 11, 15, 12, 0, 0).getTime();
const att = (over: Partial<Attempt>): Attempt => ({ exerciseId: 'th-notes-1', discipline: 'theory', skill: 'notes', level: 1, score: 80, durationSec: 180, startedAt: NOW, source: 'free', ...over });

describe.each([['sqlite', sqlite], ['memory+storage', mem]] as const)('Repo contract: %s', (_n, make) => {
  let repo: Repo;
  beforeEach(async () => { repo = make(); await repo.init(); });

  test('attempts round-trip, filter and order', async () => {
    await repo.addAttempt(att({ startedAt: NOW - 3 * DAY, score: 50 }));
    await repo.addAttempt(att({ startedAt: NOW - 1 * DAY, score: 70, discipline: 'ear', skill: 'intervals', exerciseId: 'ea-int-1', detail: { cents: 12 } }));
    await repo.addAttempt(att({ startedAt: NOW, score: 90 }));
    const all = await repo.attempts();
    expect(all.map((a) => a.score)).toEqual([90, 70, 50]);
    expect((await repo.attempts({ discipline: 'ear' }))[0].detail).toEqual({ cents: 12 });
    expect(await repo.attempts({ sinceMs: NOW - 2 * DAY })).toHaveLength(2);
    expect(await repo.attempts({ limit: 1 })).toHaveLength(1);
    expect(await repo.attempts({ exerciseId: 'ea-int-1' })).toHaveLength(1);
  });

  test('recordings: PCM round-trips bit-exactly, can be renamed, deleted and erased', async () => {
    const pcm = Int16Array.from({ length: 4410 }, (_, i) => Math.round(Math.sin(i / 7) * 20000));
    const id = await repo.addTake({ title: 'Take 1', kind: 'voice', sampleRate: 44100, durationSec: 0.1, createdAt: NOW, backing: 'Pop · G' }, pcm);
    await repo.addTake({ title: 'Take 2', kind: 'guitar', sampleRate: 44100, durationSec: 0.1, createdAt: NOW + 1 }, pcm);
    const list = await repo.takes();
    expect(list.map((t) => t.title)).toEqual(['Take 2', 'Take 1']);
    expect(list[1].backing).toBe('Pop · G');
    expect(Array.from((await repo.takePcm(id))!)).toEqual(Array.from(pcm));
    await repo.renameTake(id, 'Verse');
    expect((await repo.takes()).find((t) => t.id === id)!.title).toBe('Verse');
    await repo.deleteTake(id);
    expect(await repo.takePcm(id)).toBeNull();
    await repo.eraseAll();
    expect(await repo.takes()).toHaveLength(0);
  });

  test('tool key-value store', async () => {
    expect(await repo.getKv('range')).toBeNull();
    await repo.setKv('range', [{ low: 45, high: 69 }]);
    expect(await repo.getKv('range')).toEqual([{ low: 45, high: 69 }]);
  });

  test('assessments', async () => {
    await repo.saveAssessment({ discipline: 'ear', level: 2, rating: 61, stageScores: [90, 70, 20], takenAt: NOW });
    const a = await repo.assessments();
    expect(a).toHaveLength(1);
    expect(a[0].stageScores).toEqual([90, 70, 20]);
  });

  test('settings merge defaults and persist patches', async () => {
    const s0 = await repo.getSettings();
    expect(s0.dailyMinutes).toBe(20);
    const s1 = await repo.saveSettings({ dailyMinutes: 35, priorities: { ...s0.priorities, guitar: 3 } });
    expect(s1.priorities.guitar).toBe(3);
    expect(s1.priorities.vocals).toBe(2);
    expect((await repo.getSettings()).dailyMinutes).toBe(35);
  });

  test('plans upsert', async () => {
    await repo.savePlan({ date: '2026-12-15', minutes: 20, items: [{ exerciseId: 'a', minutes: 3, reason: 'x' }] });
    await repo.savePlan({ date: '2026-12-15', minutes: 20, items: [{ exerciseId: 'b', minutes: 3, reason: 'y' }] });
    expect((await repo.getPlan('2026-12-15'))!.items[0].exerciseId).toBe('b');
    expect(await repo.getPlan('1999-01-01')).toBeNull();
  });

  test('songbook', async () => {
    const id = await repo.addSong({ title: 'Hook', kind: 'progression', data: { slots: [['I', 'V']] }, createdAt: NOW });
    expect((await repo.songs())[0].data).toEqual({ slots: [['I', 'V']] });
    await repo.deleteSong(id);
    expect(await repo.songs()).toHaveLength(0);
  });

  test('export contains data and erase removes everything', async () => {
    await repo.addAttempt(att({}));
    await repo.saveSettings({ dailyMinutes: 40 });
    expect(JSON.parse(await repo.exportJson()).attempts).toHaveLength(1);
    await repo.eraseAll();
    expect(await repo.attempts()).toHaveLength(0);
    expect((await repo.getSettings()).dailyMinutes).toBe(20);
  });
});

test('memory repo survives a restart via storage', async () => {
  const m = new Map<string, string>();
  const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  const a = new MemoryRepo(store); await a.init();
  await a.addAttempt(att({ score: 77 }));
  const b = new MemoryRepo(store); await b.init();
  expect((await b.attempts())[0].score).toBe(77);
});

test('sqlite migrations are idempotent', async () => {
  const r = sqlite(); await r.init(); await r.init();
  await r.addAttempt(att({}));
  expect(await r.attempts()).toHaveLength(1);
});

describe('progress engine', () => {
  test('untouched discipline', () => {
    const s = disciplineStat('theory', [], []);
    expect(s.level).toBe(1); expect(s.assessed).toBe(false); expect(s.skills.every((x) => x.mastery === null)).toBe(true);
  });
  test('mastery is recency weighted per skill', () => {
    const a = [att({ score: 90, startedAt: NOW }), att({ score: 50, startedAt: NOW - DAY }), att({ score: 50, startedAt: NOW - 2 * DAY })];
    const m = disciplineStat('theory', a, []).skills.find((s) => s.id === 'notes')!;
    expect(m.mastery!).toBeGreaterThan(60); expect(m.mastery!).toBeLessThan(90); expect(m.attempts).toBe(3); expect(m.best).toBe(90);
  });
  test('placement sets level; promotion needs 5 strong scores over 3 exercises', () => {
    const asm = [{ discipline: 'theory' as const, level: 2 as const, rating: 55, stageScores: [90, 50, 10], takenAt: NOW - 10 * DAY }];
    const mk = (i: number, ex: string, score: number) => att({ level: 2, exerciseId: ex, score, startedAt: NOW - i * 1000 });
    expect(disciplineStat('theory', [], asm).level).toBe(2);
    const same = [0, 1, 2, 3, 4].map((i) => mk(i, 'th-harmony-2', 95));
    expect(disciplineStat('theory', same, asm).level).toBe(2);
    const varied = [0, 1, 2, 3, 4].map((i) => mk(i, ['th-harmony-2', 'th-triad-2', 'th-scale-2a'][i % 3], 90));
    expect(disciplineStat('theory', varied, asm).level).toBe(3);
    const weak = [0, 1, 2, 3, 4].map((i) => mk(i, ['th-harmony-2', 'th-triad-2', 'th-scale-2a'][i % 3], 60));
    expect(disciplineStat('theory', weak, asm).level).toBe(2);
  });
  test('assessment attempts never count towards promotion', () => {
    const a = [0, 1, 2, 3, 4].map((i) => att({ source: 'assessment', score: 100, exerciseId: 'x' + i, startedAt: NOW - i }));
    expect(disciplineStat('theory', a, []).level).toBe(1);
  });
  test('streak & week', () => {
    const a = [0, 1, 2].map((i) => att({ startedAt: NOW - i * DAY })).concat(att({ startedAt: NOW - 5 * DAY }));
    expect(streak(a, NOW)).toBe(3);
    expect(streak(a.slice(1), NOW)).toBe(2); // practised yesterday but not yet today keeps streak
    expect(streak([], NOW)).toBe(0);
    const w = weekMinutes(a, NOW);
    expect(w).toHaveLength(7); expect(w[6].minutes).toBe(3); expect(w[6].key).toBe(dayKey(NOW));
  });
});

describe('daily plan', () => {
  const base = (over: any = {}) => ({
    date: '2026-12-15', now: NOW, minutes: 20, quietMode: false, attempts: [] as Attempt[],
    priorities: { vocals: 2, guitar: 2, theory: 2, ear: 2, rhythm: 2, songwriting: 2 } as any,
    stats: allStats([], []), ...over,
  });
  const total = (p: ReturnType<typeof buildPlan>) => p.items.reduce((s, i) => s + i.minutes, 0);
  test('fills roughly the requested time with real exercises', () => {
    for (const m of [10, 20, 45, 90]) {
      const p = buildPlan(base({ minutes: m }));
      expect(p.items.length).toBeGreaterThan(0);
      expect(total(p)).toBeGreaterThanOrEqual(Math.min(m, 8) - 1);
      expect(total(p)).toBeLessThanOrEqual(m + 8);
      p.items.forEach((i) => expect(getExercise(i.exerciseId)).toBeDefined());
      expect(new Set(p.items.map((i) => i.exerciseId)).size).toBe(p.items.length);
    }
  });
  test('deterministic per date, different next day', () => {
    expect(buildPlan(base())).toEqual(buildPlan(base()));
    expect(buildPlan(base({ date: '2026-12-16' })).items.map((i) => i.exerciseId)).not.toEqual(buildPlan(base()).items.map((i) => i.exerciseId));
  });
  test('priority 0 excludes a discipline; priority 3 favours it', () => {
    const noGuitar = buildPlan(base({ minutes: 60, priorities: { vocals: 2, guitar: 0, theory: 2, ear: 2, rhythm: 2, songwriting: 2 } }));
    expect(noGuitar.items.every((i) => getExercise(i.exerciseId)!.discipline !== 'guitar')).toBe(true);
    const only = buildPlan(base({ minutes: 30, priorities: { vocals: 0, guitar: 0, theory: 3, ear: 0, rhythm: 0, songwriting: 0 } }));
    expect(only.items.every((i) => getExercise(i.exerciseId)!.discipline === 'theory')).toBe(true);
    expect(buildPlan(base({ priorities: { vocals: 0, guitar: 0, theory: 0, ear: 0, rhythm: 0, songwriting: 0 } })).items).toHaveLength(0);
  });
  test('quiet mode avoids the microphone', () => {
    const p = buildPlan(base({ minutes: 90, quietMode: true }));
    expect(p.items.length).toBeGreaterThan(3);
    p.items.forEach((i) => expect(getExercise(i.exerciseId)!.needs).not.toContain('mic'));
  });
  test('targets the weakest skill and respects level', () => {
    const only = { vocals: 0, guitar: 0, theory: 3, ear: 0, rhythm: 0, songwriting: 0 } as any;
    const attempts: Attempt[] = [];
    for (const s of ['notes', 'intervals', 'scales', 'chords', 'keys', 'harmony', 'modes']) for (let i = 0; i < 3; i++) attempts.push(att({ skill: s, score: 95, startedAt: NOW - 5 * DAY - i }));
    for (let i = 0; i < 3; i++) attempts.push(att({ skill: 'progressions', exerciseId: 'th-prog-1', score: 30, startedAt: NOW - 5 * DAY - i }));
    const p = buildPlan(base({ minutes: 8, priorities: only, attempts, stats: allStats(attempts, []) }));
    expect(getExercise(p.items[0].exerciseId)!.skill).toBe('progressions');
    expect(p.items[0].reason).toMatch(/Strengthen/);
  });
  test('progress marks plan items done only for plan-sourced attempts today', () => {
    const p = buildPlan(base());
    const first = p.items[0].exerciseId;
    const prog = planProgress(p, [att({ exerciseId: first, source: 'plan', startedAt: NOW })]);
    expect(prog[0].done).toBe(true);
    expect(planProgress(p, [att({ exerciseId: first, source: 'free', startedAt: NOW })])[0].done).toBe(false);
  });
  test('all exercises reachable: library covers each discipline', () => { for (const d of DISCIPLINES) expect(LIBRARY.some((e) => e.discipline === d)).toBe(true); });
});
