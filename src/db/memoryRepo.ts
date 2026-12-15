import type { Attempt, AssessmentRecord, DailyPlan, Repo, Settings, SongRecord, TakeMeta } from './types';
import { DEFAULT_SETTINGS } from './types';

export interface KeyValueStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

interface Snapshot {
  attempts: Attempt[];
  assessments: AssessmentRecord[];
  plans: Record<string, DailyPlan>;
  songs: SongRecord[];
  settings: Partial<Settings>;
  seq: number;
  kv?: Record<string, unknown>;
}

/** Same contract as SqlRepo, stored as one JSON blob. Used by the web preview and in tests. */
export class MemoryRepo implements Repo {
  /** Audio is kept in memory only (the browser preview is not the shipping target). */
  private pcm = new Map<number, Int16Array>();
  private metas: TakeMeta[] = [];
  private s: Snapshot = { attempts: [], assessments: [], plans: {}, songs: [], settings: {}, seq: 1 };
  constructor(private store?: KeyValueStore, private key = 'etude.v1') {}

  async init() {
    const raw = this.store?.getItem(this.key);
    if (raw) {
      try { this.s = { ...this.s, ...JSON.parse(raw) }; } catch {}
    }
  }
  private persist() {
    this.store?.setItem(this.key, JSON.stringify(this.s));
  }

  async addAttempt(a: Attempt) {
    const id = this.s.seq++;
    this.s.attempts.push({ ...a, id });
    this.persist();
    return id;
  }
  async attempts(f: { discipline?: string; sinceMs?: number; exerciseId?: string; limit?: number } = {}) {
    let r = this.s.attempts.filter((a) => (!f.discipline || a.discipline === f.discipline) && (!f.sinceMs || a.startedAt >= f.sinceMs) && (!f.exerciseId || a.exerciseId === f.exerciseId));
    r = r.slice().sort((a, b) => b.startedAt - a.startedAt);
    return f.limit ? r.slice(0, f.limit) : r;
  }
  async saveAssessment(a: AssessmentRecord) {
    this.s.assessments.push({ ...a, id: this.s.seq++ });
    this.persist();
  }
  async assessments() {
    return this.s.assessments.slice().sort((a, b) => a.takenAt - b.takenAt);
  }
  async getPlan(date: string) {
    return this.s.plans[date] ?? null;
  }
  async savePlan(p: DailyPlan) {
    this.s.plans[p.date] = p;
    this.persist();
  }
  async getSettings(): Promise<Settings> {
    return { ...DEFAULT_SETTINGS, ...this.s.settings, priorities: { ...DEFAULT_SETTINGS.priorities, ...(this.s.settings.priorities ?? {}) } };
  }
  async saveSettings(patch: Partial<Settings>) {
    this.s.settings = { ...(await this.getSettings()), ...patch };
    this.persist();
    return this.getSettings();
  }
  async addSong(s: SongRecord) {
    const id = this.s.seq++;
    this.s.songs.push({ ...s, id });
    this.persist();
    return id;
  }
  async songs() {
    return this.s.songs.slice().sort((a, b) => b.createdAt - a.createdAt);
  }
  async deleteSong(id: number) {
    this.s.songs = this.s.songs.filter((x) => x.id !== id);
    this.persist();
  }
  async addTake(m: TakeMeta, pcm: Int16Array) { const id = this.s.seq++; this.metas.push({ ...m, id }); this.pcm.set(id, pcm); return id; }
  async takes() { return this.metas.slice().sort((a, b) => b.createdAt - a.createdAt); }
  async takePcm(id: number) { return this.pcm.get(id) ?? null; }
  async renameTake(id: number, title: string) { const t = this.metas.find((x) => x.id === id); if (t) t.title = title; }
  async deleteTake(id: number) { this.metas = this.metas.filter((x) => x.id !== id); this.pcm.delete(id); }
  async getKv<T>(key: string) { return ((this.s.kv ?? {})[key] as T) ?? null; }
  async setKv(key: string, value: unknown) { (this.s.kv ??= {})[key] = value; this.persist(); }
  async eraseAll() {
    this.metas = []; this.pcm.clear();
    this.s = { attempts: [], assessments: [], plans: {}, songs: [], settings: {}, seq: 1 };
    this.store?.removeItem(this.key);
  }
  async exportJson() {
    return JSON.stringify({ exportedAt: new Date().toISOString(), settings: await this.getSettings(), attempts: this.s.attempts, assessments: this.s.assessments, songs: this.s.songs }, null, 2);
  }
}
