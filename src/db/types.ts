import type { Discipline, Level } from '@/exercises/types';

export interface Attempt {
  id?: number;
  exerciseId: string;
  discipline: Discipline;
  skill: string;
  level: Level;
  score: number; // 0..100
  durationSec: number;
  startedAt: number; // epoch ms
  source: 'free' | 'plan' | 'assessment';
  detail?: Record<string, unknown>;
}

export interface AssessmentRecord {
  id?: number;
  discipline: Discipline;
  level: Level;
  rating: number;
  stageScores: number[];
  takenAt: number;
  selfReported?: boolean;
}

export interface PlanItem {
  exerciseId: string;
  minutes: number;
  reason: string;
}
export interface DailyPlan {
  date: string; // YYYY-MM-DD (local)
  minutes: number;
  items: PlanItem[];
}

export interface SongRecord {
  id?: number;
  title: string;
  kind: 'progression' | 'melody' | 'lyrics' | 'structure';
  data: unknown;
  createdAt: number;
}

export interface Settings {
  mode: 'personalized' | 'free';
  dailyMinutes: number;
  /** 0 = skip, 1 = low, 2 = normal, 3 = focus */
  priorities: Record<Discipline, 0 | 1 | 2 | 3>;
  quietMode: boolean; // avoid microphone exercises
  voiceLow?: number;
  voiceHigh?: number;
  micOffsetMs: number;
  a4: number;
  welcomed: boolean;
  /** Semitone sizes (1–12) included in ear-training interval exercises. */
  intervals?: number[];
}

export const DEFAULT_SETTINGS: Settings = {
  mode: 'personalized',
  dailyMinutes: 20,
  priorities: { vocals: 2, guitar: 2, theory: 2, ear: 2, rhythm: 2, songwriting: 2 },
  quietMode: false,
  micOffsetMs: 0,
  a4: 440,
  welcomed: false,
};

export interface TakeMeta {
  id?: number;
  title: string;
  kind: 'voice' | 'guitar';
  sampleRate: number;
  durationSec: number;
  createdAt: number;
  backing?: string; // label of the backing track that played during the take
}

/** Persistence boundary. Native: SQLite. Web preview: localStorage-backed memory store. */
export interface Repo {
  init(): Promise<void>;
  addAttempt(a: Attempt): Promise<number>;
  attempts(f?: { discipline?: Discipline; sinceMs?: number; exerciseId?: string; limit?: number }): Promise<Attempt[]>;
  saveAssessment(a: AssessmentRecord): Promise<void>;
  assessments(): Promise<AssessmentRecord[]>;
  getPlan(date: string): Promise<DailyPlan | null>;
  savePlan(p: DailyPlan): Promise<void>;
  getSettings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<Settings>;
  addSong(s: SongRecord): Promise<number>;
  songs(): Promise<SongRecord[]>;
  deleteSong(id: number): Promise<void>;
  addTake(meta: TakeMeta, pcm16: Int16Array): Promise<number>;
  takes(): Promise<TakeMeta[]>;
  takePcm(id: number): Promise<Int16Array | null>;
  renameTake(id: number, title: string): Promise<void>;
  deleteTake(id: number): Promise<void>;
  getKv<T = unknown>(key: string): Promise<T | null>;
  setKv(key: string, value: unknown): Promise<void>;
  /** Wipes all user data (privacy control). */
  eraseAll(): Promise<void>;
  exportJson(): Promise<string>;
}
