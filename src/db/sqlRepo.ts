import type { Attempt, AssessmentRecord, DailyPlan, Repo, Settings, SongRecord, TakeMeta } from './types';
import { DEFAULT_SETTINGS } from './types';

/** Minimal async SQL driver so the repository is testable in Node and runs on expo-sqlite. */
export interface SqlDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: (string | number | null | Uint8Array)[]): Promise<{ lastId: number }>;
  all<T = any>(sql: string, params?: (string | number | null | Uint8Array)[]): Promise<T[]>;
}

const MIGRATIONS: string[] = [
  `CREATE TABLE IF NOT EXISTS attempts (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     exercise_id TEXT NOT NULL,
     discipline TEXT NOT NULL,
     skill TEXT NOT NULL,
     level INTEGER NOT NULL,
     score REAL NOT NULL,
     duration_sec REAL NOT NULL,
     started_at INTEGER NOT NULL,
     source TEXT NOT NULL,
     detail TEXT
   );
   CREATE INDEX IF NOT EXISTS idx_attempts_disc ON attempts(discipline, started_at);
   CREATE INDEX IF NOT EXISTS idx_attempts_ex ON attempts(exercise_id);
   CREATE TABLE IF NOT EXISTS assessments (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     discipline TEXT NOT NULL,
     level INTEGER NOT NULL,
     rating REAL NOT NULL,
     stage_scores TEXT NOT NULL,
     taken_at INTEGER NOT NULL,
     self_reported INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE IF NOT EXISTS plans (date TEXT PRIMARY KEY, json TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS songs (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     title TEXT NOT NULL,
     kind TEXT NOT NULL,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL
   );
   CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  // v2 reserved for local recordings
  `CREATE TABLE IF NOT EXISTS recordings (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     attempt_id INTEGER REFERENCES attempts(id) ON DELETE SET NULL,
     path TEXT NOT NULL,
     duration_sec REAL NOT NULL,
     created_at INTEGER NOT NULL
   );`,
  // v3: local recordings (16-bit PCM stored as a blob, fully on-device)
  `CREATE TABLE IF NOT EXISTS takes (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     title TEXT NOT NULL,
     kind TEXT NOT NULL,
     sample_rate INTEGER NOT NULL,
     duration_sec REAL NOT NULL,
     created_at INTEGER NOT NULL,
     backing TEXT,
     pcm BLOB NOT NULL
   );`,
];

export class SqlRepo implements Repo {
  constructor(private db: SqlDriver) {}

  async init() {
    const rows = await this.db.all<{ user_version: number }>('PRAGMA user_version');
    const current = rows[0]?.user_version ?? 0;
    for (let v = current; v < MIGRATIONS.length; v++) {
      await this.db.exec(MIGRATIONS[v]);
      await this.db.exec(`PRAGMA user_version = ${v + 1}`);
    }
  }

  async addAttempt(a: Attempt) {
    const r = await this.db.run(
      'INSERT INTO attempts (exercise_id, discipline, skill, level, score, duration_sec, started_at, source, detail) VALUES (?,?,?,?,?,?,?,?,?)',
      [a.exerciseId, a.discipline, a.skill, a.level, a.score, a.durationSec, a.startedAt, a.source, a.detail ? JSON.stringify(a.detail) : null],
    );
    return r.lastId;
  }

  async attempts(f: { discipline?: string; sinceMs?: number; exerciseId?: string; limit?: number } = {}) {
    const where: string[] = [];
    const p: (string | number)[] = [];
    if (f.discipline) { where.push('discipline = ?'); p.push(f.discipline); }
    if (f.sinceMs) { where.push('started_at >= ?'); p.push(f.sinceMs); }
    if (f.exerciseId) { where.push('exercise_id = ?'); p.push(f.exerciseId); }
    const sql = `SELECT * FROM attempts ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY started_at DESC ${f.limit ? 'LIMIT ' + Math.floor(f.limit) : ''}`;
    const rows = await this.db.all<any>(sql, p);
    return rows.map((r): Attempt => ({
      id: r.id, exerciseId: r.exercise_id, discipline: r.discipline, skill: r.skill, level: r.level, score: r.score,
      durationSec: r.duration_sec, startedAt: r.started_at, source: r.source, detail: r.detail ? JSON.parse(r.detail) : undefined,
    }));
  }

  async saveAssessment(a: AssessmentRecord) {
    await this.db.run('INSERT INTO assessments (discipline, level, rating, stage_scores, taken_at, self_reported) VALUES (?,?,?,?,?,?)', [
      a.discipline, a.level, a.rating, JSON.stringify(a.stageScores), a.takenAt, a.selfReported ? 1 : 0,
    ]);
  }
  async assessments() {
    const rows = await this.db.all<any>('SELECT * FROM assessments ORDER BY taken_at ASC');
    return rows.map((r): AssessmentRecord => ({ id: r.id, discipline: r.discipline, level: r.level, rating: r.rating, stageScores: JSON.parse(r.stage_scores), takenAt: r.taken_at, selfReported: !!r.self_reported }));
  }

  async getPlan(date: string) {
    const r = await this.db.all<{ json: string }>('SELECT json FROM plans WHERE date = ?', [date]);
    return r[0] ? (JSON.parse(r[0].json) as DailyPlan) : null;
  }
  async savePlan(p: DailyPlan) {
    await this.db.run('INSERT INTO plans (date, json) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET json = excluded.json', [p.date, JSON.stringify(p)]);
  }

  async getSettings(): Promise<Settings> {
    const r = await this.db.all<{ value: string }>("SELECT value FROM kv WHERE key = 'settings'");
    const saved = r[0] ? JSON.parse(r[0].value) : {};
    return { ...DEFAULT_SETTINGS, ...saved, priorities: { ...DEFAULT_SETTINGS.priorities, ...(saved.priorities ?? {}) } };
  }
  async saveSettings(patch: Partial<Settings>) {
    const next = { ...(await this.getSettings()), ...patch };
    await this.db.run("INSERT INTO kv (key, value) VALUES ('settings', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [JSON.stringify(next)]);
    return next;
  }

  async addSong(s: SongRecord) {
    return (await this.db.run('INSERT INTO songs (title, kind, data, created_at) VALUES (?,?,?,?)', [s.title, s.kind, JSON.stringify(s.data), s.createdAt])).lastId;
  }
  async songs() {
    const rows = await this.db.all<any>('SELECT * FROM songs ORDER BY created_at DESC');
    return rows.map((r): SongRecord => ({ id: r.id, title: r.title, kind: r.kind, data: JSON.parse(r.data), createdAt: r.created_at }));
  }
  async deleteSong(id: number) {
    await this.db.run('DELETE FROM songs WHERE id = ?', [id]);
  }

  async addTake(m: TakeMeta, pcm: Int16Array) {
    const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
    return (await this.db.run('INSERT INTO takes (title, kind, sample_rate, duration_sec, created_at, backing, pcm) VALUES (?,?,?,?,?,?,?)', [m.title, m.kind, m.sampleRate, m.durationSec, m.createdAt, m.backing ?? null, bytes])).lastId;
  }
  async takes() {
    const rows = await this.db.all<any>('SELECT id, title, kind, sample_rate, duration_sec, created_at, backing FROM takes ORDER BY created_at DESC');
    return rows.map((r): TakeMeta => ({ id: r.id, title: r.title, kind: r.kind, sampleRate: r.sample_rate, durationSec: r.duration_sec, createdAt: r.created_at, backing: r.backing ?? undefined }));
  }
  async takePcm(id: number) {
    const r = await this.db.all<any>('SELECT pcm FROM takes WHERE id = ?', [id]);
    if (!r[0]) return null;
    const b: Uint8Array = r[0].pcm;
    const copy = new Uint8Array(b.byteLength);
    copy.set(b);
    return new Int16Array(copy.buffer);
  }
  async renameTake(id: number, title: string) { await this.db.run('UPDATE takes SET title = ? WHERE id = ?', [title, id]); }
  async deleteTake(id: number) { await this.db.run('DELETE FROM takes WHERE id = ?', [id]); }
  async getKv<T>(key: string) {
    const r = await this.db.all<{ value: string }>('SELECT value FROM kv WHERE key = ?', ['u:' + key]);
    return r[0] ? (JSON.parse(r[0].value) as T) : null;
  }
  async setKv(key: string, value: unknown) {
    await this.db.run('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', ['u:' + key, JSON.stringify(value)]);
  }

  async eraseAll() {
    await this.db.exec('DELETE FROM takes; DELETE FROM attempts; DELETE FROM assessments; DELETE FROM plans; DELETE FROM songs; DELETE FROM kv; DELETE FROM recordings;');
  }

  async exportJson() {
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      settings: await this.getSettings(),
      attempts: await this.attempts(),
      assessments: await this.assessments(),
      songs: await this.songs(),
    }, null, 2);
  }
}
