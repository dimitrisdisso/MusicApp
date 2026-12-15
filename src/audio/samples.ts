import { publish } from './testHooks';

/**
 * Sampled instruments (FluidR3_GM piano, nylon guitar, bass, organ, strings, choir; CC BY 3.0). One sample every 3 semitones,
 * re-pitched by at most 1.5 semitones (5 at the edges) with playbackRate. If a bank is not loaded the synth falls back
 * to its oscillator voices, so audio never fails because of a missing sample.
 */
export type Kind = 'piano' | 'guitar' | 'bass' | 'organ' | 'strings' | 'choir';
export const KINDS: Kind[] = ['piano', 'guitar', 'bass', 'organ', 'strings', 'choir'];
type Bank = { midi: number; buf: any }[];
const banks = new WeakMap<object, Partial<Record<Kind, Bank>>>();
const loading = new WeakMap<object, Promise<void>>();

export function loadBanks(ctx: any, decode: (asset: number, sampleRate: number) => Promise<any>): Promise<void> {
  let p = loading.get(ctx);
  if (p) return p;
  p = (async () => {
    // lazy require so unit tests (no asset loader) never touch the mp3 files
    const { SAMPLE_FILES } = require('./sampleFiles') as typeof import('./sampleFiles');
    const mine: Partial<Record<Kind, Bank>> = {};
    banks.set(ctx, mine);
    for (const kind of KINDS) {
      const results = await Promise.all(
        SAMPLE_FILES[kind].map(async ([midi, asset]) => {
          try { return { midi, buf: await decode(asset, ctx.sampleRate) }; } catch { return null; }
        }),
      );
      mine[kind] = results.filter(Boolean) as Bank;
    }
    publish('samplesLoaded', KINDS.map((k) => mine[k]?.length ?? 0));
  })().catch(() => {});
  loading.set(ctx, p);
  return p;
}

export function nearestSample(ctx: any, kind: Kind, midi: number): { buf: any; midi: number; rate: number } | null {
  const bank = banks.get(ctx)?.[kind];
  if (!bank || !bank.length) return null;
  let best = bank[0];
  for (const s of bank) if (Math.abs(s.midi - midi) < Math.abs(best.midi - midi)) best = s;
  if (Math.abs(best.midi - midi) > 5) return null;
  return { buf: best.buf, midi: best.midi, rate: Math.pow(2, (midi - best.midi) / 12) };
}
