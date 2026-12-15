import { Rng, pick, shuffle, sample, int } from '@/music/rng';
import type { ExerciseDef, Level, ChoiceQuestion, Need, BuildCtx, Session, Discipline } from './types';

/** Correct answer + distractors from a pool, shuffled. */
export function opts(r: Rng, correct: string, pool: readonly string[], n = 4): { options: string[]; answer: number } {
  const others = shuffle(r, pool.filter((p) => p !== correct)).slice(0, n - 1);
  const options = shuffle(r, [correct, ...others]);
  return { options, answer: options.indexOf(correct) };
}

export const choice = (q: Omit<ChoiceQuestion, 'kind'>): ChoiceQuestion => ({ kind: 'choice', ...q });

export interface Variant {
  level: Level;
  title: string;
  summary: string;
  minutes?: number;
  needs?: Need[];
  instructions?: string[];
  build: (r: Rng, seed: number, ctx: BuildCtx) => Session;
}

export function family(
  baseId: string,
  discipline: Discipline,
  skill: string,
  common: { instructions: string[]; needs?: Need[]; minutes?: number },
  variants: Variant[],
): ExerciseDef[] {
  return variants.map((v) => ({
    id: `${baseId}-${v.level}${variants.filter((x) => x.level === v.level).length > 1 ? String.fromCharCode(97 + variants.filter((x) => x.level === v.level).indexOf(v)) : ''}`,
    discipline,
    skill,
    title: v.title,
    summary: v.summary,
    level: v.level,
    minutes: v.minutes ?? common.minutes ?? 4,
    needs: v.needs ?? common.needs ?? ['audio'],
    instructions: v.instructions ?? common.instructions,
    build: (seed, ctx) => v.build(mulberryFor(seed), seed, ctx),
  }));
}

import { mulberry32 } from '@/music/rng';
const mulberryFor = (seed: number) => mulberry32(seed);

export { pick, shuffle, sample, int };
