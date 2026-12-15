/** Native persistence: SQLite via expo-sqlite (on-device, no network). */
import * as SQLite from 'expo-sqlite';
import { SqlRepo, SqlDriver } from './sqlRepo';
import type { Repo } from './types';

let repo: Repo | null = null;

export async function openRepo(): Promise<Repo> {
  if (repo) return repo;
  const db = await SQLite.openDatabaseAsync('etude.db');
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const driver: SqlDriver = {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params = []) => ({ lastId: (await db.runAsync(sql, params)).lastInsertRowId }),
    all: (sql, params = []) => db.getAllAsync(sql, params) as Promise<any[]>,
  };
  const r = new SqlRepo(driver);
  await r.init();
  repo = r;
  return r;
}
