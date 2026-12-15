import type { BuildCtx, Discipline, ExerciseDef, Level, Session } from './types';
import { DISCIPLINES, SKILLS } from './types';
import { VOCALS } from './vocals';
import { GUITAR } from './guitar';
import { THEORY } from './theory';
import { EAR } from './ear';
import { RHYTHM } from './rhythm';
import { SONGWRITING } from './songwriting';

export const LIBRARY: ExerciseDef[] = [...VOCALS, ...GUITAR, ...THEORY, ...EAR, ...RHYTHM, ...SONGWRITING];

const index = new Map(LIBRARY.map((e) => [e.id, e]));
export const getExercise = (id: string): ExerciseDef | undefined => index.get(id);
export const byDiscipline = (d: Discipline) => LIBRARY.filter((e) => e.discipline === d);
export const bySkill = (d: Discipline, skill: string) => LIBRARY.filter((e) => e.discipline === d && e.skill === skill);
export const skillName = (d: Discipline, skill: string) => SKILLS[d].find((s) => s.id === skill)?.name ?? skill;

export const DEFAULT_CTX: BuildCtx = { voiceCentre: 60 };
export const buildSession = (ex: ExerciseDef, seed: number, ctx: BuildCtx = DEFAULT_CTX): Session => ex.build(seed, ctx);

export function libraryStats() {
  const out = {} as Record<Discipline, Record<Level, number>>;
  for (const d of DISCIPLINES) out[d] = { 1: 0, 2: 0, 3: 0 };
  for (const e of LIBRARY) out[e.discipline][e.level]++;
  return out;
}

/** Shorten a session for assessments: fewer questions/steps/rounds. */
export function trimSession(s: Session, n: number): Session {
  switch (s.type) {
    case 'quiz':
      return { ...s, questions: s.questions.slice(0, n) };
    case 'build':
      return { ...s, tasks: s.tasks.slice(0, Math.max(2, Math.ceil(n / 2))) };
    case 'pitch':
      return { ...s, steps: s.steps.slice(0, n) };
    case 'tap':
      return { ...s, rounds: Math.min(2, s.rounds), bars: Math.min(s.bars, 2) };
    case 'breath':
      return { ...s, rounds: 1 };
    default:
      return s;
  }
}
