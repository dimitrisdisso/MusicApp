import { family, opts, choice, pick, shuffle, int } from './util';
import type { ExerciseDef, TapSession } from './types';
import { clickTrack, patternEvents } from './cues';
import type { AudioEvent } from '@/audio/types';

const range = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

const PATTERNS: Record<1 | 2 | 3, number[][]> = {
  1: [[0, 1, 2, 3], [0, 2], [0, 1, 3], [0, 1, 2, 2.5, 3], [0, 0.5, 1, 2, 3], [0, 1, 1.5, 2, 3], [0, 2, 3]],
  2: [range(8, (i) => i / 2), [0, 0.25, 0.5, 1, 2, 2.25, 2.5, 3], [0, 1, 1.5, 2, 2.5, 3], [0, 0.75, 1.5, 2, 3], [0, 0.5, 1.5, 2, 3, 3.5]],
  3: [[0.5, 1.5, 2.5, 3.5], [0, 0.75, 1.5, 2.5, 3], [0, 1.5, 2, 3.5], [0.5, 1, 2.5, 3], [0, 0.75, 1.5, 2.25, 3], [0.25, 0.75, 1.5, 2, 3.25], [0, 1.5, 2.5, 3.5]],
};

/** 8-slot eighth-note grid text: ● hit, · rest. */
const grid = (p: number[], slots = 8) => range(slots, (i) => (p.some((x) => Math.abs(x - i / 2) < 0.01) ? '●' : '·')).join(' ');
const hasOnlyEighths = (p: number[]) => p.every((x) => Math.abs(x * 2 - Math.round(x * 2)) < 0.01);

function tap(over: Partial<TapSession> & Pick<TapSession, 'bpm' | 'user'>): TapSession {
  return { type: 'tap', beatsPerBar: 4, bars: 2, rounds: 3, gridDiv: 2, input: 'tap', tolMs: 120, click: true, ...over };
}

export const RHYTHM: ExerciseDef[] = [
  ...family('rh-beat', 'rhythm', 'beat', { instructions: ['A click counts you in for one bar.', 'Tap the pad exactly on every beat.', 'Aim to be early/late by as little as possible — the app shows your tendency.'], minutes: 3 }, [
    { level: 1, title: 'Find the Beat', summary: 'Tap quarter notes with a steady click at 70 BPM.', build: () => tap({ bpm: 70, user: [0, 1, 2, 3], tolMs: 160, rounds: 3, gridDiv: 1 }) },
    { level: 2, title: 'Beat on the Move', summary: 'Quarter notes at 100 BPM, accenting beat 1.', build: () => tap({ bpm: 100, user: [0, 1, 2, 3], tolMs: 120, rounds: 3, gridDiv: 1 }) },
    { level: 3, title: 'Backbeat Pocket', summary: 'Play only beats 2 and 4 against the click, 112 BPM.', build: () => tap({ bpm: 112, user: [1, 3], tolMs: 90, rounds: 4, gridDiv: 1 }) },
  ]),

  ...family('rh-tempo', 'rhythm', 'tempo', { instructions: ['The click plays for the first bars, then disappears.', 'Keep tapping the beat in the silence.', 'Your timing is scored against the original grid — no drift allowed.'], minutes: 4 }, [
    { level: 2, title: 'Hold the Tempo', summary: 'Click drops out after two bars — keep the pulse.', build: () => tap({ bpm: 88, user: [0, 1, 2, 3], bars: 4, rounds: 2, silentFromBar: 1, tolMs: 130, gridDiv: 1 }) },
    { level: 3, title: 'Inner Clock', summary: 'One bar of click, six bars alone at a random tempo.', build: (_r, seed) => tap({ bpm: 70 + (seed % 5) * 11, user: [0, 1, 2, 3], bars: 6, rounds: 1, silentFromBar: 0, tolMs: 100, gridDiv: 1 }) },
  ]),

  ...family('rh-sub', 'rhythm', 'subdivisions', { instructions: ['The click marks the beat.', 'Tap every subdivision shown on the grid.', 'Even spacing matters more than speed.'], minutes: 4 }, [
    { level: 1, title: 'Eighth Notes', summary: 'Two taps per beat at 70 BPM.', build: () => tap({ bpm: 70, user: range(8, (i) => i / 2), gridDiv: 2, tolMs: 120 }) },
    { level: 2, title: 'Triplets & Sixteenths', summary: 'Alternate three and four taps per beat.', build: (r) => (r() < 0.5 ? tap({ bpm: 66, user: range(12, (i) => i / 3), gridDiv: 3, tolMs: 100 }) : tap({ bpm: 76, user: range(16, (i) => i / 4), gridDiv: 4, tolMs: 90 })) },
    { level: 3, title: 'Mixed Subdivision Bar', summary: 'Beat-by-beat changes: 8ths, triplets, 16ths, 8ths.', build: () => tap({ bpm: 72, user: [0, 0.5, 1, 4 / 3, 5 / 3, 2, 2.25, 2.5, 2.75, 3, 3.5], gridDiv: 4, tolMs: 85 }) },
  ]),

  ...family('rh-echo', 'rhythm', 'patterns', { instructions: ['Listen to the one-bar pattern.', 'Then tap it back on the pad while the click continues.', 'Each pattern repeats for two bars.'], minutes: 4 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Rhythm Echo: Quarters & Eighths', 'Rhythm Echo: Sixteenths', 'Rhythm Echo: Off-beats'][lvl - 1],
      summary: ['Copy short patterns of quarters and eighths.', 'Busier patterns with sixteenth notes.', 'Syncopated patterns that avoid the downbeat.'][lvl - 1],
      build: (r: any) => tap({ bpm: lvl === 1 ? 70 : lvl === 2 ? 84 : 92, user: pick(r, PATTERNS[lvl as 1 | 2 | 3]), echo: true, bars: 2, rounds: 3, gridDiv: lvl === 2 ? 4 : 2, tolMs: lvl === 1 ? 140 : lvl === 2 ? 110 : 95 }),
    })),
  ]),

  ...family('rh-sync', 'rhythm', 'syncopation', { instructions: ['Play the highlighted off-beat pattern against the steady click.', 'Resist the urge to tap on the click itself.'], minutes: 4 }, [
    { level: 2, title: 'Off-Beat Eighths', summary: 'Tap only the “and” of every beat.', build: () => tap({ bpm: 80, user: [0.5, 1.5, 2.5, 3.5], gridDiv: 2, tolMs: 105 }) },
    { level: 3, title: 'Push & Anticipation', summary: 'Anticipated chords in a funk-style groove.', build: (r) => tap({ bpm: 90, user: pick(r, [[0, 0.75, 1.5, 2.5, 3], [0.5, 1, 2.5, 3.5], [0, 1.5, 2.25, 3]]), gridDiv: 4, tolMs: 90 }) },
  ]),

  ...family('rh-poly', 'rhythm', 'polyrhythm', { instructions: ['Two layers play at once: the tone is the guide, you tap the other layer.', 'The grid shows both lanes.', 'Lock onto the bar start — that’s where the two meet.'], minutes: 5 }, [
    { level: 2, title: '3 Against 2', summary: 'Tap three evenly across the bar over a two-pulse guide.', build: () => tap({ bpm: 66, user: [0, 4 / 3, 8 / 3], guide: [{ pattern: [0, 2], voice: 'tone', midi: 67 }], click: false, bars: 2, rounds: 3, gridDiv: 3, tolMs: 120, label: '3 : 2' }) },
    { level: 3, title: '4 Against 3', summary: 'Tap four evenly across the bar over a three-pulse guide.', build: () => tap({ bpm: 60, user: [0, 1, 2, 3], guide: [{ pattern: [0, 4 / 3, 8 / 3], voice: 'tone', midi: 67 }], click: false, bars: 2, rounds: 3, gridDiv: 3, tolMs: 100, label: '4 : 3' }) },
    { level: 3, title: '3 Against 4', summary: 'The reverse: three taps over four steady pulses.', build: () => tap({ bpm: 60, user: [0, 4 / 3, 8 / 3], guide: [{ pattern: [0, 1, 2, 3], voice: 'click' }], click: false, bars: 2, rounds: 3, gridDiv: 3, tolMs: 100, label: '3 : 4' }) },
  ]),

  // ---------------------------------------------------------------- listening
  ...family('rh-meter', 'rhythm', 'meter', { instructions: ['Listen for where the strong accents fall.', 'Count the pulses between accents.', 'Choose the time signature.'], minutes: 3 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Time Signatures: 2, 3, 4', 'Simple vs Compound', 'Odd Meters'][lvl - 1],
      summary: ['Hear 2/4, 3/4 and 4/4.', '3/4 against 6/8, 4/4 against 12/8.', '5/4, 7/8, 9/8, 5/8.'][lvl - 1],
      build: (r: any) => {
        const bank: Record<number, { name: string; unit: number; groups: number[] }[]> = {
          1: [{ name: '2/4', unit: 1, groups: [1, 1] }, { name: '3/4', unit: 1, groups: [1, 1, 1] }, { name: '4/4', unit: 1, groups: [1, 1, 1, 1] }],
          2: [{ name: '3/4', unit: 0.5, groups: [2, 2, 2] }, { name: '6/8', unit: 0.5, groups: [3, 3] }, { name: '4/4', unit: 0.5, groups: [2, 2, 2, 2] }, { name: '12/8', unit: 0.5, groups: [3, 3, 3, 3] }],
          3: [{ name: '5/4', unit: 1, groups: [3, 2] }, { name: '7/8', unit: 0.5, groups: [2, 2, 3] }, { name: '9/8', unit: 0.5, groups: [3, 3, 3] }, { name: '5/8', unit: 0.5, groups: [3, 2] }, { name: '6/8', unit: 0.5, groups: [3, 3] }, { name: '7/4', unit: 1, groups: [4, 3] }],
        };
        const set = bank[lvl];
        return { type: 'quiz' as const, questions: Array.from({ length: 8 }, () => {
          const m = pick(r, set);
          const bpm = lvl === 1 ? 100 : 180;
          const spu = 60 / bpm;
          const ev: AudioEvent[] = [];
          for (let bar = 0; bar < 3; bar++) {
            let u = bar * m.groups.reduce((a, b) => a + b, 0);
            m.groups.forEach((g, gi) => {
              for (let k = 0; k < g; k++) {
                const first = gi === 0 && k === 0;
                ev.push({ t: u * spu, dur: 0.05, voice: first ? 'accent' : 'click', gain: first ? 0.7 : k === 0 ? 0.55 : 0.18 });
                u++;
              }
            });
          }
          const o = opts(r, m.name, set.map((x) => x.name), Math.min(4, set.length));
          return choice({ prompt: 'Which time signature?', audio: ev, ...o, explain: `Groups: ${m.groups.join(' + ')}${lvl > 1 ? ' pulses' : ' beats'}. The loudest click marks the downbeat.` });
        }) };
      },
    })),
  ]),

  ...family('rh-tempoq', 'rhythm', 'tempo', { instructions: ['Listen to the click.', 'Estimate the tempo.'], minutes: 3 }, [
    { level: 1, title: 'Tempo Words', summary: 'Largo, Andante, Moderato, Allegro, Presto.', build: (r) => {
      const terms: [string, number][] = [['Largo', 52], ['Andante', 78], ['Moderato', 106], ['Allegro', 138], ['Presto', 180]];
      return { type: 'quiz' as const, questions: Array.from({ length: 8 }, () => {
        const [name, bpm] = pick(r, terms);
        const o = opts(r, name, terms.map((t) => t[0]), 4);
        return choice({ prompt: 'How fast is this?', audio: clickTrack(bpm + int(r, -5, 5), 12, 4), ...o, explain: `${name} ≈ ${bpm} BPM.` });
      }) };
    } },
    { level: 3, title: 'Name That BPM', summary: 'Pick the tempo within ±6%.', build: (r) => ({ type: 'quiz', questions: Array.from({ length: 8 }, () => {
      const bpm = int(r, 60, 150);
      const wrong = [0.88, 0.94, 1.07, 1.14].map((f) => Math.round(bpm * f));
      const choices = shuffle(r, [bpm, ...wrong.slice(0, 3)]).map(String);
      return choice({ prompt: 'Which tempo is closest?', audio: clickTrack(bpm, 12, 4), options: choices, answer: choices.indexOf(String(bpm)), explain: `It was ${bpm} BPM.` });
    }) }) },
  ]),

  ...family('rh-read', 'rhythm', 'patterns', { instructions: ['A one-bar pattern plays (4/4, eighth-note grid).', '● = a note, · = silence.', 'Pick the grid that matches what you heard.'], minutes: 3 }, [
    ...[1, 2].map((lvl) => ({
      level: lvl as 1 | 2,
      title: lvl === 1 ? 'Which Rhythm Did You Hear?' : 'Spot the Syncopation',
      summary: lvl === 1 ? 'Match simple patterns to the eighth-note grid.' : 'Patterns with off-beat accents.',
      build: (r: any) => {
        const bank = (lvl === 1 ? PATTERNS[1] : [...PATTERNS[3], ...PATTERNS[1]]).filter(hasOnlyEighths);
        return { type: 'quiz' as const, questions: Array.from({ length: 8 }, () => {
          const p = pick(r, bank);
          const bpm = 80;
          const audio: AudioEvent[] = [...clickTrack(bpm, 4, 4, 4).map((e) => ({ ...e, gain: 0.25 })), ...patternEvents(bpm, 4, p, 2, 'tone', 72, 4 * (60 / bpm))];
          const o = opts(r, grid(p), bank.map((x) => grid(x)), 4);
          return choice({ prompt: 'Which pattern is it?', audio, ...o });
        }) };
      },
    })),
  ]),

  ...family('rh-subq', 'rhythm', 'subdivisions', { instructions: ['The beat clicks steadily.', 'The tones between clicks divide each beat.', 'Name the subdivision.'], minutes: 3 }, [
    { level: 1, title: 'Hear the Subdivision', summary: 'Eighths, triplets or sixteenths?', build: (r) => {
      const opt: [string, number][] = [['Eighth notes', 2], ['Triplets', 3], ['Sixteenth notes', 4]];
      return { type: 'quiz' as const, questions: Array.from({ length: 8 }, () => {
        const [name, div] = pick(r, opt);
        const bpm = 72;
        const spb = 60 / bpm;
        const ev: AudioEvent[] = [];
        for (let b = 0; b < 4; b++) {
          ev.push({ t: b * spb, dur: 0.05, voice: 'accent', gain: 0.5 });
          for (let k = 0; k < div; k++) ev.push({ t: b * spb + (k * spb) / div, dur: 0.09, voice: 'tone', midi: 76, gain: 0.35 });
        }
        const o = opts(r, name, opt.map((x) => x[0]), 3);
        return choice({ prompt: 'How is the beat divided?', audio: ev, ...o });
      }) };
    } },
  ]),
];
