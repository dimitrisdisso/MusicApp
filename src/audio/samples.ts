/**
 * Sampled instruments (FluidR3_GM piano and nylon guitar, CC BY 3.0). One sample every 3 semitones,
 * re-pitched by at most 1.5 semitones with playbackRate. If a bank is not loaded the synth falls back
 * to its oscillator voices, so audio never fails because of a missing sample.
 */
export type Kind = 'piano' | 'guitar';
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
    for (const kind of ['piano', 'guitar'] as Kind[]) {
      const results = await Promise.all(
        SAMPLE_FILES[kind].map(async ([midi, asset]) => {
          try { return { midi, buf: await decode(asset, ctx.sampleRate) }; } catch { return null; }
        }),
      );
      mine[kind] = results.filter(Boolean) as Bank;
    }
  })().catch(() => {});
  loading.set(ctx, p);
  return p;
}

export function nearestSample(ctx: any, kind: Kind, midi: number): { buf: any; rate: number } | null {
  const bank = banks.get(ctx)?.[kind];
  if (!bank || !bank.length) return null;
  let best = bank[0];
  for (const s of bank) if (Math.abs(s.midi - midi) < Math.abs(best.midi - midi)) best = s;
  if (Math.abs(best.midi - midi) > 3) return null;
  return { buf: best.buf, rate: Math.pow(2, (midi - best.midi) / 12) };
}
