import { family, pick, int, shuffle } from './util';
import type { ExerciseDef, PitchStep, PitchSession } from './types';
import { N, scaleMidi, midiName, SCALES, intervalBySemis } from '@/music/theory';

const voiceNote = (m: number, label?: string): PitchStep => ({ kind: 'hold', midi: m, ms: 1300, label: label ?? midiName(m, false) });
const SOLFEGE = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti', 'Do'];

function voice(over: Partial<PitchSession> & { steps: PitchStep[] }): PitchSession {
  return { type: 'pitch', instrument: 'voice', tolerance: 50, octaveAgnostic: true, reference: true, ...over };
}

export const VOCALS: ExerciseDef[] = [
  ...family('vo-warm', 'vocals', 'warmup', { instructions: ['Hum or sing “ng / ooh” gently — never push.', 'Follow the moving guide tone up and down.', 'The goal is a smooth, connected slide.'], needs: ['mic', 'audio'], minutes: 3 }, [
    { level: 1, title: 'Hum Siren: Fifth', summary: 'Glide up a fifth and back with the guide.', build: (_r, _s, ctx) => voice({ tolerance: 100, steps: [
      { kind: 'glide', midi: ctx.voiceCentre - 3, toMidi: ctx.voiceCentre + 4, ms: 3500, label: 'Slide up', sub: 'hum “mmm”' },
      { kind: 'glide', midi: ctx.voiceCentre + 4, toMidi: ctx.voiceCentre - 3, ms: 3500, label: 'Slide down', sub: 'stay connected' },
      { kind: 'glide', midi: ctx.voiceCentre - 3, toMidi: ctx.voiceCentre + 4, ms: 3500, label: 'Again — softer', sub: 'lighter touch' },
    ] }) },
    { level: 2, title: 'Octave Siren', summary: 'A full octave slide through your passaggio.', build: (_r, _s, ctx) => voice({ tolerance: 90, steps: [
      { kind: 'glide', midi: ctx.voiceCentre - 5, toMidi: ctx.voiceCentre + 7, ms: 4500, label: 'Up an octave', sub: 'ooh → ee' },
      { kind: 'glide', midi: ctx.voiceCentre + 7, toMidi: ctx.voiceCentre - 5, ms: 4500, label: 'Back down' },
      { kind: 'glide', midi: ctx.voiceCentre - 5, toMidi: ctx.voiceCentre + 7, ms: 3500, label: 'Faster' },
    ] }) },
    { level: 3, title: 'Siren with Hold', summary: 'Slide, land and hold the target in tune.', build: (_r, _s, ctx) => voice({ tolerance: 40, steps: [
      { kind: 'glide', midi: ctx.voiceCentre - 4, toMidi: ctx.voiceCentre + 5, ms: 3000, label: 'Slide to the top' },
      { kind: 'hold', midi: ctx.voiceCentre + 5, ms: 2000, label: midiName(ctx.voiceCentre + 5, false), sub: 'land and hold', ref: false },
      { kind: 'glide', midi: ctx.voiceCentre + 5, toMidi: ctx.voiceCentre - 4, ms: 3000, label: 'Slide home' },
      { kind: 'hold', midi: ctx.voiceCentre - 4, ms: 2000, label: midiName(ctx.voiceCentre - 4, false), sub: 'land and hold', ref: false },
    ] }) },
  ]),

  ...family('vo-match', 'vocals', 'pitch', { instructions: ['A reference tone plays.', 'Sing the same note — any octave is fine.', 'The trace shows your pitch against the target band.'], needs: ['mic', 'audio'], minutes: 4 }, [
    { level: 1, title: 'Note Matching', summary: 'Match single notes in a comfortable range.', build: (r, _s, ctx) => voice({ tolerance: 50, steps: Array.from({ length: 6 }, () => voiceNote(ctx.voiceCentre + int(r, -4, 5))) }) },
    { level: 2, title: 'Pitch Accuracy', summary: 'Wider spread, tighter target.', build: (r, _s, ctx) => voice({ tolerance: 35, steps: Array.from({ length: 8 }, () => voiceNote(ctx.voiceCentre + int(r, -6, 8))) }) },
    { level: 3, title: 'Pinpoint Pitch', summary: 'Land within ±20 cents without the reference.', build: (r, _s, ctx) => voice({ tolerance: 22, steps: Array.from({ length: 8 }, (_x, i) => ({ ...voiceNote(ctx.voiceCentre + int(r, -7, 9)), ref: i % 2 === 0 })) }) },
  ]),

  ...family('vo-scale', 'vocals', 'scales', { instructions: ['The scale plays through once.', 'Sing each degree as it lights up.', 'Use solfège (Do Re Mi) if it helps.'], needs: ['mic', 'audio'], minutes: 4 }, [
    { level: 1, title: 'Sing the Major Scale', summary: 'Do–Re–Mi up the scale with a reference tone.', build: (_r, _s, ctx) => {
      const sc = scaleMidi(N('C'), 'major', 0).map((m) => m + (ctx.voiceCentre - 5 - 0) - 0).map((_m, i) => ctx.voiceCentre - 5 + [0, 2, 4, 5, 7, 9, 11, 12][i]);
      return voice({ tolerance: 50, steps: sc.map((m, i) => ({ kind: 'hold' as const, midi: m, ms: 1000, label: SOLFEGE[i], sub: midiName(m, false) })) });
    } },
    { level: 2, title: 'Scale Up & Down', summary: 'Sing up and back without the guide on every note.', build: (_r, _s, ctx) => {
      const up = [0, 2, 4, 5, 7, 9, 11, 12].map((x) => ctx.voiceCentre - 5 + x);
      const all = [...up, ...up.slice(0, -1).reverse()];
      return voice({ tolerance: 38, steps: all.map((m, i) => ({ kind: 'hold' as const, midi: m, ms: 800, label: SOLFEGE[i < 8 ? i : 14 - i], sub: midiName(m, false), ref: i === 0 })) });
    } },
    { level: 3, title: 'Modes & Pentatonics', summary: 'Sing Dorian or minor pentatonic from memory.', build: (r, _s, ctx) => {
      const key = pick(r, ['dorian', 'mixolydian', 'minorPentatonic', 'lydian']);
      const semis = SCALES[key].formula.map(([, s]) => s);
      const up = [...semis, 12].map((x) => ctx.voiceCentre - 5 + x);
      return voice({ tolerance: 28, steps: up.map((m, i) => ({ kind: 'hold' as const, midi: m, ms: 800, label: `${SCALES[key].name.split(' ')[0]} ${i + 1}`, sub: midiName(m, false), ref: i === 0 })) });
    } },
  ]),

  ...family('vo-interval', 'vocals', 'intonation', { instructions: ['You hear a root note — sing it.', 'Then sing the named interval above it. The target is not played.', 'Review shows whether you tend to sing sharp or flat.'], needs: ['mic', 'audio'], minutes: 4 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Interval Singing: 3rds & 5ths', 'Interval Singing: Everything Up to an Octave', 'Interval Leaps: Intonation Check'][lvl - 1],
      summary: ['Sing a major 3rd, perfect 5th or octave above a root.', 'Seconds through sixths.', 'Wide leaps with tight tolerance.'][lvl - 1],
      build: (r: any, _s: number, ctx: any) => {
        const set = lvl === 1 ? [4, 7, 12] : lvl === 2 ? [2, 3, 4, 5, 7, 8, 9] : [5, 6, 8, 9, 10, 11, 12];
        const steps: PitchStep[] = [];
        for (let i = 0; i < 4; i++) {
          const root = ctx.voiceCentre - 4 + int(r, 0, 3);
          const iv = intervalBySemis(pick(r, set));
          steps.push({ kind: 'hold', midi: root, ms: 1000, label: `Root ${midiName(root, false)}`, sub: 'sing the root' });
          steps.push({ kind: 'hold', midi: root + iv.semis, ms: 1100, label: iv.name, sub: `target: ${midiName(root + iv.semis, false)}`, ref: false });
        }
        return voice({ tolerance: lvl === 1 ? 50 : lvl === 2 ? 38 : 28, steps });
      },
    })),
  ]),

  ...family('vo-stable', 'vocals', 'stability', { instructions: ['A target note plays.', 'Match it and hold as steadily as possible for the whole bar.', 'Straight tone — no wobble. The wobble figure is the spread of your pitch in cents.'], needs: ['mic', 'audio'], minutes: 3 }, [
    { level: 1, title: 'Hold It: 4 Seconds', summary: 'Sustain one note without drifting.', build: (r, _s, ctx) => voice({ tolerance: 45, steps: Array.from({ length: 3 }, () => ({ kind: 'hold' as const, midi: ctx.voiceCentre + int(r, -3, 4), ms: 4000, label: 'Hold', sub: 'sing “ah”' })) }) },
    { level: 2, title: 'Hold It: 6 Seconds', summary: 'Longer sustain, tighter tolerance.', build: (r, _s, ctx) => voice({ tolerance: 30, steps: Array.from({ length: 3 }, () => ({ kind: 'hold' as const, midi: ctx.voiceCentre + int(r, -4, 5), ms: 6000, label: 'Hold', sub: 'sing “oh”' })) }) },
    { level: 3, title: 'Hold It: Crescendo', summary: 'Eight seconds. Grow louder without going sharp.', build: (r, _s, ctx) => voice({ tolerance: 20, steps: Array.from({ length: 2 }, () => ({ kind: 'hold' as const, midi: ctx.voiceCentre + int(r, -4, 5), ms: 8000, label: 'Hold & swell', sub: 'start soft, end strong' })) }) },
  ]),

  ...family('vo-breath', 'vocals', 'breath', { instructions: ['Breathe low into your belly, shoulders still.', 'Make a steady, even sound (“sss” or “ah”) for as long as you can.', 'Score = duration vs. target plus how even your airflow stays.'], needs: ['mic'], minutes: 3 }, [
    { level: 1, title: 'Steady “Sss”: 10 s', summary: 'Hiss out evenly for ten seconds.', build: () => ({ type: 'breath', targetSec: 10, rounds: 3, sound: 'sss' }) },
    { level: 2, title: 'Steady “Sss”: 18 s', summary: 'Build capacity with longer, even exhales.', build: () => ({ type: 'breath', targetSec: 18, rounds: 3, sound: 'sss' }) },
    { level: 3, title: 'Sustain “Ah”: 28 s', summary: 'Voiced, even and relaxed for nearly half a minute.', build: () => ({ type: 'breath', targetSec: 28, rounds: 2, sound: 'ah' }) },
  ]),

  ...family('vo-range', 'vocals', 'range', { instructions: ['Sing the lowest comfortable note you can hold for a second.', 'Then the highest comfortable note — no straining!', 'Etude saves your range and tunes future exercises to it.'], needs: ['mic'], minutes: 3 }, [
    { level: 1, title: 'Find Your Range', summary: 'Measure your lowest and highest comfortable notes.', build: () => ({ type: 'range' }) },
    { level: 2, title: 'Range Ladder', summary: 'Five-note patterns climbing in semitone steps.', build: (_r, _s, ctx) => {
      const base = (ctx.voiceLow ?? ctx.voiceCentre - 6) + 2;
      const steps: PitchStep[] = [];
      for (let k = 0; k < 4; k++) [0, 2, 4, 2, 0].forEach((o, i) => steps.push({ kind: 'hold', midi: base + k * 2 + o, ms: 650, label: `Step ${k + 1}`, sub: midiName(base + k * 2 + o, false), ref: i === 0 }));
      return voice({ tolerance: 40, steps });
    } },
  ]),

  ...family('vo-melody', 'vocals', 'melody', { instructions: ['The phrase plays first, then each note is shown.', 'Sing each note in turn, in time with your own breath.'], needs: ['mic', 'audio'], minutes: 4 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Sing the Phrase: Stepwise', 'Sing the Phrase: Skips', 'Sing the Phrase: Leaps'][lvl - 1],
      summary: ['Short, easy phrases moving by step.', 'Thirds and fourths join the steps.', 'Wide leaps and longer notes.'][lvl - 1],
      build: (r: any, _s: number, ctx: any) => {
        const len = lvl === 1 ? 4 : lvl === 2 ? 6 : 8;
        const steps: PitchStep[] = [];
        const tonic = ctx.voiceCentre - 4;
        let idx = 0;
        const degs: number[] = [idx];
        const major = [0, 2, 4, 5, 7, 9, 11, 12, 14];
        while (degs.length < len) {
          const maxJ = lvl === 1 ? 1 : lvl === 2 ? 2 : 4;
          idx = Math.max(0, Math.min(8, idx + (r() < 0.5 ? -1 : 1) * int(r, 1, maxJ)));
          degs.push(idx);
        }
        const midis = degs.map((d) => tonic + major[d]);
        midis.forEach((m, i) => steps.push({ kind: 'hold', midi: m, ms: 900, label: midiName(m, false), sub: `note ${i + 1} of ${len}`, ref: false, preview: i === 0 ? midis : undefined }));
        return voice({ tolerance: lvl === 1 ? 50 : lvl === 2 ? 40 : 30, steps });
      },
    })),
  ]),
];
void shuffle;
