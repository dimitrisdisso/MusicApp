import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { openRepo } from '@/db';
import type { Attempt, AssessmentRecord, DailyPlan, Repo, Settings } from '@/db/types';
import { DEFAULT_SETTINGS } from '@/db/types';
import { allStats, dayKey, DisciplineStat } from '@/engine/progress';
import { buildPlan } from '@/engine/plan';
import type { BuildCtx, Discipline } from '@/exercises/types';

interface AppState {
  ready: boolean;
  settings: Settings;
  attempts: Attempt[];
  assessments: AssessmentRecord[];
  stats: Record<Discipline, DisciplineStat>;
  plan: DailyPlan | null;
  buildCtx: BuildCtx;
  repo: Repo | null;
  refresh(): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  record(a: Attempt): Promise<void>;
  recordAssessment(a: AssessmentRecord): Promise<void>;
  regeneratePlan(): Promise<void>;
  eraseAll(): Promise<void>;
}

const Ctx = createContext<AppState | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const repoRef = useRef<Repo | null>(null);
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [plan, setPlan] = useState<DailyPlan | null>(null);

  const stats = useMemo(() => allStats(attempts, assessments), [attempts, assessments]);

  const makePlan = useCallback(async (s: Settings, at: Attempt[], st: ReturnType<typeof allStats>, force: boolean) => {
    const repo = repoRef.current!;
    const now = Date.now();
    const date = dayKey(now);
    let p = await repo.getPlan(date);
    if (!p || force) {
      p = buildPlan({ date, now, minutes: s.dailyMinutes, priorities: s.priorities, stats: st, attempts: at, quietMode: s.quietMode });
      await repo.savePlan(p);
    }
    setPlan(p);
  }, []);

  const load = useCallback(async (force = false) => {
    const repo = repoRef.current!;
    const [s, at, as] = await Promise.all([repo.getSettings(), repo.attempts(), repo.assessments()]);
    setSettings(s); setAttempts(at); setAssessments(as);
    await makePlan(s, at, allStats(at, as), force);
  }, [makePlan]);

  useEffect(() => {
    (async () => {
      repoRef.current = await openRepo();
      await load();
      setReady(true);
    })();
  }, [load]);

  const value = useMemo<AppState>(() => ({
    ready, settings, attempts, assessments, stats, plan, repo: repoRef.current,
    buildCtx: {
      voiceCentre: settings.voiceLow !== undefined && settings.voiceHigh !== undefined ? Math.round((settings.voiceLow + settings.voiceHigh) / 2) : 60,
      voiceLow: settings.voiceLow, voiceHigh: settings.voiceHigh,
      intervals: settings.intervals,
    },
    refresh: () => load(false),
    updateSettings: async (patch) => {
      const next = await repoRef.current!.saveSettings(patch);
      setSettings(next);
      if (patch.priorities || patch.dailyMinutes !== undefined || patch.quietMode !== undefined) await makePlan(next, attempts, stats, true);
    },
    record: async (a) => { await repoRef.current!.addAttempt(a); await load(false); },
    recordAssessment: async (a) => { await repoRef.current!.saveAssessment(a); await load(true); },
    regeneratePlan: () => load(true),
    eraseAll: async () => { await repoRef.current!.eraseAll(); await load(true); },
  }), [ready, settings, attempts, assessments, stats, plan, load, makePlan]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
