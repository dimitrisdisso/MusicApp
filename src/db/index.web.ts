/** Web preview persistence: same Repo contract, localStorage-backed. (Product targets are iOS/Android → SQLite.) */
import { MemoryRepo } from './memoryRepo';
import type { Repo } from './types';

let repo: Repo | null = null;

export async function openRepo(): Promise<Repo> {
  if (repo) return repo;
  const store = typeof localStorage !== 'undefined' ? localStorage : undefined;
  const r = new MemoryRepo(store);
  await r.init();
  repo = r;
  return r;
}
