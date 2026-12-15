import type { AudioEvent, DrumVoice } from '@/audio/types';
import type { Chunk } from '@/audio/sequencer';

export const LANES: DrumVoice[] = ['hat', 'openhat', 'ride', 'clap', 'snare', 'rim', 'tom', 'kick'];
export const LANE_NAMES: Record<DrumVoice, string> = { kick: 'Kick', snare: 'Snare', hat: 'Hi-hat', openhat: 'Open hat', clap: 'Clap', tom: 'Tom', rim: 'Rim', ride: 'Ride' };

/** Grid pattern: `steps` per bar; each lane has a velocity (0 off, 0.5 ghost/soft, 1 full) per step. */
export interface DrumPattern {
  id: string;
  name: string;
  style: string;
  steps: number;
  /** steps per beat (4 = sixteenths in 4/4, 3 = triplets, 2 = eighths) */
  perBeat: number;
  beats: number;
  swing: number; // 0..0.66 delay applied to odd steps (even = on-beat)
  defaultBpm: number;
  lanes: Partial<Record<DrumVoice, number[]>>;
}

const row = (s: string): number[] => [...s.replace(/\s/g, '')].map((c) => (c === 'x' ? 1 : c === 'o' ? 0.5 : c === 'X' ? 1 : 0));
const P = (id: string, name: string, style: string, perBeat: number, beats: number, defaultBpm: number, lanes: Record<string, string>, swing = 0): DrumPattern => ({
  id, name, style, steps: perBeat * beats, perBeat, beats, swing, defaultBpm,
  lanes: Object.fromEntries(Object.entries(lanes).map(([k, v]) => [k, row(v)])) as any,
});

export const DRUM_PRESETS: DrumPattern[] = [
  P('rock8', 'Straight rock', 'Rock', 2, 4, 110, { hat: 'x x x x x x x x', snare: '. . x . . . x .', kick: 'x . . . x x . .' }),
  P('rock16', 'Driving rock 16ths', 'Rock', 4, 4, 100, { hat: 'xoxo xoxo xoxo xoxo', snare: '.... x... .... x...', kick: 'x... ..x. x.x. ....' }),
  P('pop', 'Pop backbeat', 'Pop', 2, 4, 104, { hat: 'x x x x x x x x', clap: '. . x . . . x .', snare: '. . x . . . x .', kick: 'x . . . . x x .' }),
  P('hiphop', 'Boom-bap', 'Hip-hop', 4, 4, 88, { hat: 'x.x. x.x. x.x. x.xo', snare: '.... x... .... x...', kick: 'x..x ..x. .x.. ..x.' }, 0.12),
  P('funk', 'Funk 16ths', 'Funk', 4, 4, 98, { hat: 'xxxx xxxx xxxx xxxx', snare: '.... x..o .o.. x..o', kick: 'x..x ..x. .x.. ..x.' }, 0.05),
  P('disco', 'Four on the floor', 'Disco', 4, 4, 118, { kick: 'x... x... x... x...', openhat: '..x. ..x. ..x. ..x.', hat: 'x.x. x.x. x.x. x.x.', clap: '.... x... .... x...' }),
  P('shuffle', 'Blues shuffle', 'Blues', 3, 4, 92, { ride: 'x.x x.x x.x x.x', snare: '... x.. ... x..', kick: 'x.. ... x.. ...' }),
  P('slowblues', 'Slow 12/8', 'Blues', 3, 4, 64, { hat: 'xxx xxx xxx xxx', snare: '... x.. ... x..', kick: 'x.. ... ..x ...' }),
  P('reggae', 'One drop', 'Reggae', 2, 4, 78, { hat: 'x x x x x x x x', rim: '. . . . . . . .', snare: '. . . . x . . .', kick: '. . . . x . . .' }),
  P('bossa', 'Bossa nova', 'Latin', 2, 4, 120, { hat: 'x x x x x x x x', rim: 'x . . x . . x .', kick: 'x . . x x . . x' }),
  P('jazz', 'Jazz swing', 'Jazz', 3, 4, 120, { ride: 'x.x x.x x.x x.x', hat: '... x.. ... x..', kick: 'o.. ... o.. ...' }),
  P('waltz', 'Waltz', 'Folk', 2, 3, 96, { kick: 'x . . . . .', snare: '. . x . x .', hat: 'x x x x x x' }),
  P('ballad', 'Slow ballad', 'Ballad', 2, 4, 70, { hat: 'x x x x x x x x', snare: '. . x . . . x .', kick: 'x . . . . x x .' }),
  P('metal', 'Double-kick', 'Metal', 4, 4, 150, { kick: 'x.x. x.x. x.x. x.x.', snare: '.... x... .... x...', ride: 'x... x... x... x...' }),
  P('half', 'Half-time', 'Rock', 2, 4, 130, { hat: 'x x x x x x x x', snare: '. . . . x . . .', kick: 'x . . . . . x .' }),
];
// repair the generated rows so each lane length equals steps
for (const p of DRUM_PRESETS) for (const k of Object.keys(p.lanes) as DrumVoice[]) {
  const r = p.lanes[k]!;
  if (r.length !== p.steps) p.lanes[k] = Array.from({ length: p.steps }, (_, i) => r[i] ?? 0);
}

export const clonePattern = (p: DrumPattern): DrumPattern => ({ ...p, lanes: Object.fromEntries(Object.entries(p.lanes).map(([k, v]) => [k, [...(v as number[])]])) as any });

/** Resize the grid (e.g. 16 → 12 steps, 4/4 → 3/4), keeping what fits. */
export function reshape(p: DrumPattern, perBeat: number, beats: number): DrumPattern {
  const steps = perBeat * beats;
  const lanes: Partial<Record<DrumVoice, number[]>> = {};
  for (const k of Object.keys(p.lanes) as DrumVoice[]) lanes[k] = Array.from({ length: steps }, (_, i) => (perBeat === p.perBeat ? p.lanes[k]![i] ?? 0 : 0));
  return { ...p, perBeat, beats, steps, lanes };
}

export const stepSeconds = (p: DrumPattern, bpm: number) => 60 / bpm / p.perBeat;
export const barLength = (p: DrumPattern, bpm: number) => (60 / bpm) * p.beats;

export function toggleCell(p: DrumPattern, lane: DrumVoice, step: number): DrumPattern {
  const q = clonePattern(p);
  const r = (q.lanes[lane] ??= Array(q.steps).fill(0));
  r[step] = r[step] === 0 ? 1 : r[step] === 1 ? 0.5 : 0;
  return q;
}

/** One bar of events. `mute` lanes are silent; `gains` scales lanes. Swing delays odd 16ths/8ths (or the 2nd/3rd triplet partial is left alone). */
export function drumBar(p: DrumPattern, bpm: number, o: { mute?: Partial<Record<DrumVoice, boolean>>; gains?: Partial<Record<DrumVoice, number>>; volume?: number } = {}): Chunk {
  const sec = stepSeconds(p, bpm);
  const events: AudioEvent[] = [];
  const marks: Chunk['marks'] = [];
  for (let i = 0; i < p.steps; i++) {
    const swing = p.perBeat % 2 === 0 && i % 2 === 1 ? p.swing * sec : 0;
    const t = i * sec + swing;
    if (i % p.perBeat === 0) marks.push({ t, data: { step: i, beat: i / p.perBeat } });
    else marks.push({ t, data: { step: i } });
    for (const lane of LANES) {
      const v = p.lanes[lane]?.[i] ?? 0;
      if (v > 0 && !o.mute?.[lane]) events.push({ t, dur: lane === 'openhat' || lane === 'ride' ? 0.3 : 0.12, voice: lane, midi: lane === 'tom' ? 48 : undefined, gain: (o.volume ?? 0.8) * v * (o.gains?.[lane] ?? 1) });
    }
  }
  return { events, length: barLength(p, bpm), marks };
}
