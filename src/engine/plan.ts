import type { Attempt, DailyPlan, PlanItem } from '@/db/types';
import { DISCIPLINES, Discipline, Level, SKILLS } from '@/exercises/types';
import { LIBRARY, skillName } from '@/exercises/library';
import type { DisciplineStat } from './progress';
import { DAY, dayKey } from './progress';
import { hashString, mulberry32 } from '@/music/rng';

export interface PlanInput {
  date: string; // YYYY-MM-DD
  now: number;
  minutes: number;
  priorities: Record<Discipline, 0 | 1 | 2 | 3>;
  stats: Record<Discipline, DisciplineStat>;
  attempts: Attempt[];
  quietMode: boolean;
}

const PRIORITY_WEIGHT = { 0: 0, 1: 0.5, 2: 1, 3: 2 } as const;

/**
 * Daily setlist. Disciplines are weighted by user priority × need (low rating,
 * long since last practised); inside each, the weakest/stalest skill is chosen at
 * the player's level, avoiding exercises done in the last two days.
 */
export function buildPlan(inp: PlanInput): DailyPlan {
  const rng = mulberry32(hashString(inp.date));
  const active = DISCIPLINES.filter((d) => inp.priorities[d] > 0);
  if (!active.length) return { date: inp.date, minutes: inp.minutes, items: [] };

  const need = (d: Discipline) => {
    const s = inp.stats[d];
    const days = s.lastAt ? Math.min(14, (inp.now - s.lastAt) / DAY) : 14;
    return PRIORITY_WEIGHT[inp.priorities[d]] * (1 + (1 - s.rating / 100) * 0.8 + days / 14) * (0.9 + rng() * 0.2);
  };
  const ranked = active.map((d) => ({ d, w: need(d) })).sort((a, b) => b.w - a.w);
  const k = Math.max(1, Math.min(ranked.length, Math.round(inp.minutes / 7)));
  const chosen = ranked.slice(0, k);
  const totalW = chosen.reduce((s, c) => s + c.w, 0);

  const recentIds = new Set(inp.attempts.filter((a) => inp.now - a.startedAt < 2 * DAY).map((a) => a.exerciseId));
  const items: PlanItem[] = [];
  let used = 0;

  for (const c of chosen) {
    let budget = Math.max(3, Math.round((inp.minutes * c.w) / totalW));
    const stat = inp.stats[c.d];
    const usedSkills = new Set<string>();
    while (budget > 0) {
      const pickSkill = SKILLS[c.d]
        .filter((s) => !usedSkills.has(s.id))
        .map((s) => {
          const st = stat.skills.find((x) => x.id === s.id)!;
          const stale = st.lastAt ? Math.min(10, (inp.now - st.lastAt) / DAY) : 10;
          const weak = st.mastery === null ? 45 : 100 - st.mastery;
          return { id: s.id, st, score: weak + stale * 2 + rng() * 6 };
        })
        .filter((s) => LIBRARY.some((e) => e.discipline === c.d && e.skill === s.id && (!inp.quietMode || !e.needs.includes('mic'))))
        .sort((a, b) => b.score - a.score)[0];
      if (!pickSkill) break;
      usedSkills.add(pickSkill.id);
      const target: Level = pickSkill.st.mastery !== null && pickSkill.st.mastery >= 85 && stat.level < 3 ? ((stat.level + 1) as Level) : stat.level;
      const pool = LIBRARY.filter((e) => e.discipline === c.d && e.skill === pickSkill.id && (!inp.quietMode || !e.needs.includes('mic')));
      const ex = pool
        .map((e) => ({ e, s: Math.abs(e.level - target) * 10 + (recentIds.has(e.id) ? 25 : 0) + rng() * 3 }))
        .sort((a, b) => a.s - b.s)[0].e;
      if (items.some((i) => i.exerciseId === ex.id)) continue;
      const reason =
        pickSkill.st.mastery === null ? `New: ${skillName(c.d, pickSkill.id)}`
        : pickSkill.st.mastery < 70 ? `Strengthen ${skillName(c.d, pickSkill.id)} (${pickSkill.st.mastery}%)`
        : target > stat.level ? `Stretch: ${skillName(c.d, pickSkill.id)} at a higher level`
        : `Keep ${skillName(c.d, pickSkill.id)} sharp`;
      items.push({ exerciseId: ex.id, minutes: ex.minutes, reason });
      used += ex.minutes;
      budget -= ex.minutes;
      if (used >= inp.minutes + 2) break;
    }
    if (used >= inp.minutes + 2) break;
  }
  return { date: inp.date, minutes: inp.minutes, items };
}

/** Which plan items already have a matching attempt today. */
export function planProgress(plan: DailyPlan, attempts: Attempt[]) {
  const done = new Set(attempts.filter((a) => a.source === 'plan' && dayKey(a.startedAt) === plan.date).map((a) => a.exerciseId));
  return plan.items.map((i) => ({ ...i, done: done.has(i.exerciseId) }));
}
