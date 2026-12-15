import type { Attempt, AssessmentRecord } from '@/db/types';
import { DISCIPLINES, SKILLS, Discipline, Level } from '@/exercises/types';

export const DAY = 86_400_000;

export const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Recency-weighted mean of the latest attempts (newest first in `attempts`). */
export function weightedRecent(scores: number[], n = 8, decay = 0.85): number | null {
  const xs = scores.slice(0, n);
  if (!xs.length) return null;
  let w = 1, sum = 0, tot = 0;
  for (const s of xs) { sum += s * w; tot += w; w *= decay; }
  return sum / tot;
}

export interface SkillStat {
  id: string;
  name: string;
  mastery: number | null; // 0..100, null = untouched
  attempts: number;
  best: number;
  lastAt: number | null;
  trend: number; // recent minus older mean
}

export interface DisciplineStat {
  discipline: Discipline;
  assessed: boolean;
  placementLevel: Level;
  level: Level;
  rating: number; // 0..100 blended view of where you are now
  levelProgress: number; // 0..1 towards the next level
  attempts: number;
  minutes: number;
  lastAt: number | null;
  skills: SkillStat[];
}

export function disciplineStat(d: Discipline, attempts: Attempt[], assessments: AssessmentRecord[]): DisciplineStat {
  const mine = attempts.filter((a) => a.discipline === d).sort((a, b) => b.startedAt - a.startedAt);
  const practice = mine.filter((a) => a.source !== 'assessment');
  const asm = assessments.filter((a) => a.discipline === d).sort((a, b) => b.takenAt - a.takenAt)[0];
  const placementLevel: Level = asm ? asm.level : 1;

  // promotion: five recent scores ≥ 80 across ≥ 3 different exercises at the current level
  let level: Level = placementLevel;
  for (let l = placementLevel; l < 3; l++) {
    const atLevel = practice.filter((a) => a.level === l && (!asm || a.startedAt >= asm.takenAt));
    const last5 = atLevel.slice(0, 5);
    const distinct = new Set(atLevel.map((a) => a.exerciseId)).size;
    if (last5.length >= 5 && distinct >= 3 && last5.reduce((s, a) => s + a.score, 0) / 5 >= 80) level = (l + 1) as Level;
    else break;
  }
  const atCur = practice.filter((a) => a.level === level).slice(0, 5);
  const avgCur = atCur.length ? atCur.reduce((s, a) => s + a.score, 0) / atCur.length : 0;
  const levelProgress = level === 3 && atCur.length >= 5 && avgCur >= 80 ? 1 : Math.min(1, atCur.length / 5) * 0.4 + Math.min(1, avgCur / 80) * 0.6;

  const skills: SkillStat[] = SKILLS[d].map((s) => {
    const xs = practice.filter((a) => a.skill === s.id);
    const scores = xs.map((a) => a.score);
    const recent = scores.slice(0, 4);
    const older = scores.slice(4, 8);
    return {
      id: s.id, name: s.name, mastery: weightedRecent(scores) === null ? null : Math.round(weightedRecent(scores)!),
      attempts: xs.length, best: scores.length ? Math.max(...scores) : 0, lastAt: xs[0]?.startedAt ?? null,
      trend: recent.length && older.length ? Math.round(avg(recent) - avg(older)) : 0,
    };
  });

  const recentAvg = weightedRecent(practice.map((a) => a.score), 10);
  let rating = asm ? asm.rating : 0;
  if (recentAvg !== null) {
    const levelBase = (level - 1) * 30; // an 80% at Advanced outranks an 80% at Beginner
    const performance = levelBase + recentAvg * 0.4 + (level === 1 ? 0 : 0);
    rating = asm ? Math.round(asm.rating * 0.4 + performance * 0.6) : Math.round(performance);
  }
  return {
    discipline: d, assessed: !!asm, placementLevel, level, rating: Math.max(0, Math.min(100, Math.round(rating))), levelProgress,
    attempts: mine.length, minutes: Math.round(mine.reduce((s, a) => s + a.durationSec, 0) / 60), lastAt: mine[0]?.startedAt ?? null, skills,
  };
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function allStats(attempts: Attempt[], assessments: AssessmentRecord[]) {
  return Object.fromEntries(DISCIPLINES.map((d) => [d, disciplineStat(d, attempts, assessments)])) as Record<Discipline, DisciplineStat>;
}

/** Consecutive practised days ending today (or yesterday, so the streak isn't lost before you practise). */
export function streak(attempts: Attempt[], now: number): number {
  const days = new Set(attempts.filter((a) => a.source !== 'assessment').map((a) => dayKey(a.startedAt)));
  let n = 0;
  let t = now;
  if (!days.has(dayKey(t))) t -= DAY;
  while (days.has(dayKey(t))) { n++; t -= DAY; }
  return n;
}

/** Minutes practised on each of the last 7 days, oldest first. */
export function weekMinutes(attempts: Attempt[], now: number): { key: string; minutes: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const key = dayKey(now - (6 - i) * DAY);
    const m = attempts.filter((a) => dayKey(a.startedAt) === key).reduce((s, a) => s + a.durationSec, 0) / 60;
    return { key, minutes: Math.round(m * 10) / 10 };
  });
}
