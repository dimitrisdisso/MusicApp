import { family, opts, choice, pick, shuffle, int } from './util';
import type { ExerciseDef, QuizQuestion, PitchStep } from './types';
import { INTERVALS, CHORD_TYPES, chordFromNumeral, KeyDef, N, noteToMidi, midiName, pcOf, chordMidi, scaleMidi, SCALES } from '@/music/theory';
import { seq, together, arpeggio, progressionEvents, chordEvents, clickTrack } from './cues';
import type { AudioEvent } from '@/audio/types';

const DEG_LABEL = ['1', '♭2', '2', '♭3', '3', '4', '♯4', '5', '♭6', '6', '♭7', '7'];
const MAJOR_DEG_SEMIS = [0, 2, 4, 5, 7, 9, 11];

/** The learner's chosen intervals (two or more) replace the level's default set; otherwise the level set is used. */
export function chosenIntervals(levelSet: typeof INTERVALS, chosen?: number[]): typeof INTERVALS {
  if (!chosen || chosen.length < 2) return levelSet;
  const picked = INTERVALS.filter((i) => i.semis > 0 && chosen.includes(i.semis));
  return picked.length >= 2 ? picked : levelSet;
}

function intervalQuestions(r: any, set: typeof INTERVALS, mode: 'asc' | 'mixed' | 'all', n = 10): QuizQuestion[] {
  const names = set.map((i) => i.name);
  return Array.from({ length: n }, () => {
    const iv = pick(r, set);
    const root = int(r, 55, 69);
    const dir = mode === 'asc' ? 'asc' : pick(r, mode === 'mixed' ? ['asc', 'desc'] : ['asc', 'desc', 'harm']);
    const a = dir === 'desc' ? root + iv.semis : root;
    const b = dir === 'desc' ? root : root + iv.semis;
    const audio = dir === 'harm' ? together([root, root + iv.semis], 1.3) : dir === 'desc' ? seq([b + 0 === root ? root + iv.semis : a, root], 0.8) : seq([a, b], 0.8);
    const o = opts(r, iv.name, names, Math.min(4, names.length));
    return choice({
      prompt: dir === 'harm' ? 'Two notes sound together. Which interval?' : dir === 'desc' ? 'Descending interval — which one?' : 'Ascending interval — which one?',
      audio, ...o,
      explain: `${iv.name}: ${iv.semis} semitones. Try to remember a song that starts with it.`,
    });
  });
}

function tonicCadence(tonic: number): AudioEvent[] {
  const key: KeyDef = { tonic: { letter: 0, acc: 0 }, mode: 'major' };
  void key;
  const tri = (root: number, third = 4) => [root, root + third, root + 7];
  return [
    ...together(tri(tonic), 0.7, 'tone', 0, 0.3),
    ...together([tonic + 5, tonic + 9, tonic + 12], 0.7, 'tone', 0.75, 0.3),
    ...together([tonic + 7, tonic + 11, tonic + 14], 0.7, 'tone', 1.5, 0.3),
    ...together(tri(tonic), 1.0, 'tone', 2.25, 0.3),
  ];
}

const PROG_BANK: Record<1 | 2 | 3, { name: string; nums: string[]; minor?: boolean }[]> = {
  1: [
    { name: 'I – IV – V – I', nums: ['I', 'IV', 'V', 'I'] },
    { name: 'I – V – vi – IV', nums: ['I', 'V', 'vi', 'IV'] },
    { name: 'I – vi – IV – V', nums: ['I', 'vi', 'IV', 'V'] },
    { name: 'I – IV – I – V', nums: ['I', 'IV', 'I', 'V'] },
  ],
  2: [
    { name: 'I – IV – V – I', nums: ['I', 'IV', 'V', 'I'] },
    { name: 'I – V – vi – IV', nums: ['I', 'V', 'vi', 'IV'] },
    { name: 'ii – V – I – I', nums: ['ii', 'V', 'I', 'I'] },
    { name: 'I – iii – IV – V', nums: ['I', 'iii', 'IV', 'V'] },
    { name: 'vi – IV – I – V', nums: ['vi', 'IV', 'I', 'V'] },
    { name: 'I – IV – vi – V', nums: ['I', 'IV', 'vi', 'V'] },
  ],
  3: [
    { name: 'I – ♭VII – IV – I', nums: ['I', 'bVII', 'IV', 'I'] },
    { name: 'ii – V – I – vi', nums: ['ii7', 'V7', 'Imaj7', 'vi7'] },
    { name: 'I – vi – ii – V', nums: ['Imaj7', 'vi7', 'ii7', 'V7'] },
    { name: 'I – ♭VI – ♭VII – I', nums: ['I', 'bVI', 'bVII', 'I'] },
    { name: 'I – iv – I – V', nums: ['I', 'iv', 'I', 'V'] },
    { name: 'I – V – IV – I', nums: ['I', 'V', 'IV', 'I'] },
    { name: 'I – III – IV – iv', nums: ['I', 'III', 'IV', 'iv'] },
  ],
};

export const EAR: ExerciseDef[] = [
  ...family('ea-int', 'ear', 'intervals', { instructions: ['Listen to the two notes.', 'Choose the interval you heard.', 'Replay as often as you like — replays are free.'], minutes: 4 }, [
    { level: 1, title: 'Intervals: The Core Five', summary: 'Ascending 2nds, 3rds, 4ths, 5ths and octaves.',
      build: (r, _s, ctx) => ({ type: 'quiz', questions: intervalQuestions(r, chosenIntervals(INTERVALS.filter((i) => [2, 4, 5, 7, 12].includes(i.semis)), ctx.intervals), 'asc') }) },
    { level: 2, title: 'Intervals Up & Down', summary: 'Eleven intervals, ascending and descending.',
      build: (r, _s, ctx) => ({ type: 'quiz', questions: intervalQuestions(r, chosenIntervals(INTERVALS.filter((i) => i.semis > 0 && i.semis !== 6), ctx.intervals), 'mixed') }) },
    { level: 3, title: 'Intervals: Everything', summary: 'All intervals incl. tritone, harmonic and melodic.',
      build: (r, _s, ctx) => ({ type: 'quiz', questions: intervalQuestions(r, chosenIntervals(INTERVALS.filter((i) => i.semis > 0), ctx.intervals), 'all', 12) }) },
  ]),

  ...family('ea-chord', 'ear', 'chords', { instructions: ['A chord plays: first spread, then together.', 'Name its quality.'], minutes: 4 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Major or Minor?', 'Four Triad Colours', 'Seventh Chord Colours'][lvl - 1],
      summary: ['Hear the difference between happy and sad.', 'Major, minor, diminished, augmented.', 'Maj7, dominant 7, min7 and half-diminished.'][lvl - 1],
      build: (r: any) => {
        const pool = lvl === 1 ? ['maj', 'min'] : lvl === 2 ? ['maj', 'min', 'dim', 'aug'] : ['maj7', 'dom7', 'min7', 'm7b5'];
        const names = pool.map((p) => CHORD_TYPES[p].name);
        return { type: 'quiz' as const, questions: Array.from({ length: 10 }, () => {
          const t = pick(r, pool);
          const root = int(r, 48, 59);
          const notes = CHORD_TYPES[t].formula.map(([, s]) => root + s);
          const audio = [...arpeggio(notes, 0.4), ...together(notes, 1.2, 'tone', notes.length * 0.4 + 0.1)];
          const o = opts(r, CHORD_TYPES[t].name, names, Math.min(4, names.length));
          return choice({ prompt: 'What kind of chord is this?', audio, ...o, explain: `${CHORD_TYPES[t].name}: ${CHORD_TYPES[t].formula.map(([, s]) => s).join('–')} semitones above the root.` });
        }) };
      },
    })),
  ]),

  ...family('ea-rel', 'ear', 'relative', { instructions: ['A short cadence establishes the key (do).', 'Then a single note plays.', 'Which scale degree is it?'], minutes: 4 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Scale Degrees: Do, Mi, Sol', 'Scale Degrees: All Seven', 'Chromatic Scale Degrees'][lvl - 1],
      summary: ['Locate 1, 3 and 5 inside the key.', 'Hear the pull of every diatonic note.', 'Name any of the twelve semitones relative to tonic.'][lvl - 1],
      build: (r: any) => {
        const semisPool = lvl === 1 ? [0, 4, 7] : lvl === 2 ? MAJOR_DEG_SEMIS : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
        const labels = semisPool.map((s) => DEG_LABEL[s]);
        return { type: 'quiz' as const, questions: Array.from({ length: 10 }, () => {
          const tonic = int(r, 55, 64);
          const s = pick(r, semisPool);
          const octave = lvl === 3 && r() < 0.3 ? -12 : 0;
          const audio = [...tonicCadence(tonic), ...seq([tonic + s + octave + 12], 1.0, 0, 'tone', 3.5)];
          const o = opts(r, DEG_LABEL[s], labels, Math.min(4, labels.length));
          return choice({ prompt: 'Which scale degree is the final note?', audio, ...o, explain: `Degree ${DEG_LABEL[s]} is ${s} semitones above the tonic.` });
        }) };
      },
    })),
  ]),

  ...family('ea-prog', 'ear', 'progressions', { instructions: ['The key is C major (a different key each time).', 'Listen to four chords.', 'Identify the progression.'], minutes: 4 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Four-Chord Songs', 'Pop & Classical Progressions', 'Modal, Borrowed & Jazz Harmony'][lvl - 1],
      summary: ['Recognise the most common progressions.', 'Cadences, ii–V–I and pop turnarounds.', 'Hear ♭VII, ♭VI and seventh-chord motions.'][lvl - 1],
      build: (r: any) => {
        const bank = PROG_BANK[lvl as 1 | 2 | 3];
        return { type: 'quiz' as const, questions: Array.from({ length: 8 }, () => {
          const it = pick(r, bank);
          const tonic = pick(r, ['C', 'G', 'D', 'A', 'F', 'Bb', 'E'].map(N));
          const key: KeyDef = { tonic, mode: 'major' };
          const audio = progressionEvents(key, it.nums, 1.1);
          const o = opts(r, it.name, bank.map((b) => b.name), 4);
          return choice({ prompt: 'Which progression is this?', audio, ...o, explain: `Played as ${it.nums.join(' – ')}.` });
        }) };
      },
    })),
  ]),

  ...family('ea-dict', 'ear', 'dictation', { instructions: ['Hear the tonic chord, then a short melody.', 'Enter the scale degrees in order with the number pad.', 'Replay as many times as you need.'], minutes: 5 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Melodic Dictation: 3 Notes', 'Melodic Dictation: 5 Notes', 'Melodic Dictation: 6 Notes & Leaps'][lvl - 1],
      summary: ['Short stepwise melodies in major.', 'Longer phrases with small leaps.', 'Wide leaps and notes below the tonic.'][lvl - 1],
      build: (r: any) => {
        const labels = lvl === 3 ? ['5↓', '6↓', '7↓', '1', '2', '3', '4', '5', '6', '7', '8'] : ['1', '2', '3', '4', '5', '6', '7'];
        const semis = lvl === 3 ? [-5, -3, -1, 0, 2, 4, 5, 7, 9, 11, 12] : MAJOR_DEG_SEMIS;
        const len = lvl === 1 ? 3 : lvl === 2 ? 5 : 6;
        return { type: 'quiz' as const, questions: Array.from({ length: 6 }, () => {
          const tonic = int(r, 55, 63);
          const startPool = lvl === 3 ? [3, 5, 7] : [0, 2, 4];
          let idx = pick(r, startPool);
          const melody = [idx];
          while (melody.length < len) {
            const maxStep = lvl === 1 ? 1 : lvl === 2 ? 2 : 4;
            let step = (r() < 0.5 ? -1 : 1) * int(r, 1, maxStep);
            if (lvl === 1 && r() < 0.2) step = 0;
            const nx = Math.max(0, Math.min(labels.length - 1, idx + step));
            melody.push(nx);
            idx = nx;
          }
          const notes = melody.map((i) => tonic + semis[i]);
          const audio = [...together([tonic, tonic + 4, tonic + 7], 0.9, 'tone', 0, 0.28), ...seq(notes, 0.55, 0.05, 'tone', 1.2)];
          return { kind: 'sequence' as const, prompt: `Enter the ${len} notes you hear`, audio, options: labels, answer: melody, explain: `Melody: ${melody.map((i) => labels[i]).join(' ')}` };
        }) };
      },
    })),
  ]),

  ...family('ea-sing', 'ear', 'melody', { instructions: ['Listen to the melody.', 'Then sing it back note by note — the app listens.', 'You can sing in your own octave.'], needs: ['mic', 'audio'], minutes: 5 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Echo Me: 3 Notes', 'Echo Me: 4 Notes', 'Echo Me: 5 Notes with Leaps'][lvl - 1],
      summary: ['Hear a short phrase, sing it back.', 'Slightly longer phrases.', 'Longer phrases with larger intervals.'][lvl - 1],
      build: (r: any, _seed: number, ctx: any) => {
        const tonic = ctx.voiceCentre - 3;
        const len = lvl + 2;
        const steps: PitchStep[] = [];
        for (let k = 0; k < 3; k++) {
          let idx = pick(r, [0, 2, 4]);
          const phrase: number[] = [idx];
          while (phrase.length < len) {
            idx = Math.max(0, Math.min(7, idx + (r() < 0.5 ? -1 : 1) * int(r, 1, lvl === 3 ? 3 : 2)));
            phrase.push(idx);
          }
          const midis = phrase.map((i) => tonic + [0, 2, 4, 5, 7, 9, 11, 12][i]);
          midis.forEach((m, i) => steps.push({ kind: 'hold', midi: m, ms: 700, label: `Phrase ${k + 1} · note ${i + 1} of ${len}`, ref: false, preview: i === 0 ? midis : undefined }));
        }
        return { type: 'pitch' as const, instrument: 'voice' as const, steps, tolerance: lvl === 1 ? 55 : lvl === 2 ? 45 : 35, octaveAgnostic: true, reference: false, recall: true, waitMs: 6000 };
      },
    })),
  ]),
];

void midiName; void pcOf; void chordMidi; void SCALES; void noteToMidi; void shuffle; void chordEvents; void clickTrack; void chordFromNumeral;
