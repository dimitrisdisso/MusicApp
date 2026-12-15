import type { AudioEvent } from '@/audio/types';
import type { KeyDef } from '@/music/theory';

export type Discipline = 'vocals' | 'guitar' | 'theory' | 'ear' | 'rhythm' | 'songwriting';
export const DISCIPLINES: Discipline[] = ['vocals', 'guitar', 'theory', 'ear', 'rhythm', 'songwriting'];
export type Level = 1 | 2 | 3;
export const LEVEL_NAMES: Record<Level, string> = { 1: 'Beginner', 2: 'Intermediate', 3: 'Advanced' };

// ------------------------------------------------------------------ visuals
export type Visual =
  | { type: 'piano'; highlight?: number[]; from?: number; to?: number; labelHighlight?: boolean }
  | { type: 'fretboard'; marks: { string: number; fret: number; label?: string }[]; frets?: number }
  | { type: 'keysig'; sig: number; minor?: boolean }
  | { type: 'circle'; highlight?: number[]; minor?: boolean }
  | { type: 'chordbox'; frets: (number | 'x')[]; name?: string }
  | { type: 'rhythm'; beats: number; events: number[]; label?: string }
  | { type: 'big'; text: string; sub?: string };

// ------------------------------------------------------------------ sessions
export interface ChoiceQuestion {
  kind: 'choice';
  prompt: string;
  visual?: Visual;
  audio?: AudioEvent[];
  options: string[];
  answer: number;
  explain?: string;
}
export interface SequenceQuestion {
  kind: 'sequence';
  prompt: string;
  audio: AudioEvent[];
  options: string[]; // input buttons
  answer: number[]; // indices into options
  explain?: string;
}
export type QuizQuestion = ChoiceQuestion | SequenceQuestion;
export interface QuizSession {
  type: 'quiz';
  questions: QuizQuestion[];
}

export interface BuildTask {
  prompt: string;
  hint?: string;
  /** Pitch classes that must be selected (order-free). */
  answerPcs: number[];
  /** Keyboard window (MIDI). */
  from: number;
  to: number;
  /** Fixed, pre-selected keys the learner can't change (e.g. the root). */
  locked?: number[];
  audio?: AudioEvent[]; // played on success
  explain?: string;
}
export interface BuildSession {
  type: 'build';
  tasks: BuildTask[];
}

export interface PitchStep {
  kind: 'hold' | 'glide' | 'bend' | 'vibrato' | 'chord';
  midi: number;
  toMidi?: number;
  ms: number;
  label: string;
  sub?: string; // e.g. "string 3 · fret 5"
  ref?: boolean; // override session.reference for this step
  beats?: number; // paced sessions: length in beats
  /** MIDI notes played as a melody right before this step (listen-then-sing phrases). */
  preview?: number[];
  semis?: number; // bend size
  pcs?: number[]; // chord pitch classes (root first)
  vib?: { minRate: number; maxRate: number; minDepth: number; maxDepth: number };
  fret?: { string: number; fret: number }[];
  shape?: (number | 'x')[];
}
export interface PitchSession {
  type: 'pitch';
  instrument: 'voice' | 'guitar';
  steps: PitchStep[];
  tolerance: number; // cents
  octaveAgnostic: boolean;
  /** Play the reference before each step. */
  reference: boolean;
  /** Hide the target (listen-and-repeat). */
  recall?: boolean;
  /** Back-to-back steps locked to a metronome. */
  paced?: { bpm: number };
  chroma?: boolean;
  /** How long to wait for the player to start (ms) before a step counts as missed. */
  waitMs?: number;
}

export interface TapSession {
  type: 'tap';
  bpm: number;
  beatsPerBar: number;
  bars: number; // user-scored bars per round
  rounds: number;
  user: number[]; // expected hits, beat positions within a bar
  /** Extra audible layers (for polyrhythm / backing), beat positions within the bar. */
  guide?: { pattern: number[]; voice: 'click' | 'accent' | 'tone'; midi?: number; beatsPerBar?: number }[];
  /** Per-beat subdivision grid for display. */
  gridDiv: number;
  echo?: boolean; // app plays pattern first, then you repeat
  silentFromBar?: number; // click removed for the scored bars (hold-the-tempo)
  input: 'tap' | 'mic';
  tolMs: number;
  accentEvery?: number;
  label?: string;
  /** Play a beat click (default true). Polyrhythms use guide layers instead. */
  click?: boolean;
  /** Tempo ladder: add this many BPM each round. */
  bpmStep?: number;
}

export interface BreathSession {
  type: 'breath';
  targetSec: number;
  rounds: number;
  sound: string; // "ssss", "ahh"
}
export interface RangeSession {
  type: 'range';
}

// --- songwriting
export interface Rule<C> {
  id: string;
  text: string;
  weight?: number;
  test: (c: C) => boolean;
}
export interface ProgressionSection {
  name: string;
  slots: number;
  palette: string[]; // roman numerals offered
  fixed?: (string | null)[]; // pre-filled slots
}
export interface ProgressionCompose {
  tool: 'progression';
  key: KeyDef;
  bpm: number;
  sections: ProgressionSection[];
  rules: Rule<string[][]>[];
}
export interface MelodyCompose {
  tool: 'melody';
  key: KeyDef;
  bpm: number;
  chords: string[]; // numerals, one per bar
  stepsPerBar: number;
  rules: Rule<MelodyInput>[];
}
export interface MelodyInput {
  notes: (number | null)[]; // scale degree index 0..7(+) per step, null = rest
  chordsDegrees: number[][]; // chord tones as scale-degree indices per bar (mod 7)
  stepsPerBar: number;
}
export interface LyricsCompose {
  tool: 'lyrics';
  theme: string;
  lines: number;
  syllables: number[]; // target per line
  scheme: string; // 'AABB'
  rules: Rule<string[]>[];
}
export interface StructureCompose {
  tool: 'structure';
  slots: number;
  pool: string[];
  bpm: number;
  barsOf: Record<string, number>;
  rules: Rule<string[]>[];
  budgetSec?: number;
}
export type ComposeSpec = ProgressionCompose | MelodyCompose | LyricsCompose | StructureCompose;
export interface ComposeSession {
  type: 'compose';
  brief: string;
  spec: ComposeSpec;
}

export type Session = QuizSession | BuildSession | PitchSession | TapSession | BreathSession | RangeSession | ComposeSession;

// ------------------------------------------------------------------ definitions
export type Need = 'mic' | 'audio';

export interface BuildCtx {
  /** Centre of the user's comfortable vocal range as MIDI (default 60). */
  voiceCentre: number;
  voiceLow?: number;
  voiceHigh?: number;
  /** Interval sizes (semitones) the learner chose to practise in ear training. */
  intervals?: number[];
}

export interface ExerciseDef {
  id: string;
  discipline: Discipline;
  skill: string;
  title: string;
  summary: string;
  level: Level;
  minutes: number;
  needs: Need[];
  instructions: string[];
  build: (seed: number, ctx: BuildCtx) => Session;
}

export const SKILLS: Record<Discipline, { id: string; name: string }[]> = {
  vocals: [
    { id: 'warmup', name: 'Warm-ups' },
    { id: 'pitch', name: 'Pitch accuracy' },
    { id: 'range', name: 'Vocal range' },
    { id: 'intonation', name: 'Intonation' },
    { id: 'stability', name: 'Stability' },
    { id: 'breath', name: 'Breath control' },
    { id: 'scales', name: 'Scale singing' },
    { id: 'melody', name: 'Melody' },
  ],
  guitar: [
    { id: 'fretboard', name: 'Fretboard' },
    { id: 'picking', name: 'Picking' },
    { id: 'scales', name: 'Scales' },
    { id: 'chords', name: 'Chords' },
    { id: 'riffs', name: 'Riffs' },
    { id: 'bends', name: 'Bends' },
    { id: 'vibrato', name: 'Vibrato' },
    { id: 'speed', name: 'Speed' },
    { id: 'accuracy', name: 'Accuracy' },
    { id: 'timing', name: 'Timing' },
    { id: 'solos', name: 'Solos' },
  ],
  theory: [
    { id: 'notes', name: 'Notes' },
    { id: 'intervals', name: 'Intervals' },
    { id: 'scales', name: 'Scales' },
    { id: 'chords', name: 'Chord construction' },
    { id: 'keys', name: 'Keys & circle of fifths' },
    { id: 'harmony', name: 'Harmony' },
    { id: 'modes', name: 'Modes' },
    { id: 'progressions', name: 'Progressions' },
  ],
  ear: [
    { id: 'intervals', name: 'Intervals' },
    { id: 'chords', name: 'Chords' },
    { id: 'relative', name: 'Relative pitch' },
    { id: 'progressions', name: 'Progressions' },
    { id: 'dictation', name: 'Melodic dictation' },
    { id: 'melody', name: 'Melody reproduction' },
  ],
  rhythm: [
    { id: 'beat', name: 'Beat' },
    { id: 'subdivisions', name: 'Subdivisions' },
    { id: 'tempo', name: 'Tempo' },
    { id: 'meter', name: 'Time signatures' },
    { id: 'syncopation', name: 'Syncopation' },
    { id: 'patterns', name: 'Patterns' },
    { id: 'polyrhythm', name: 'Polyrhythms' },
  ],
  songwriting: [
    { id: 'progressions', name: 'Chord progressions' },
    { id: 'melody', name: 'Melody' },
    { id: 'lyrics', name: 'Lyrics' },
    { id: 'structure', name: 'Song structure' },
    { id: 'development', name: 'Verse & chorus' },
    { id: 'bridge', name: 'Bridges' },
    { id: 'harmony', name: 'Harmony' },
    { id: 'challenge', name: 'Challenges' },
  ],
};

export const DISCIPLINE_INFO: Record<Discipline, { name: string; tagline: string }> = {
  vocals: { name: 'Singing', tagline: 'Pitch, range, breath and control' },
  guitar: { name: 'Electric Guitar', tagline: 'Technique, scales, riffs and solos' },
  theory: { name: 'Music Theory', tagline: 'How music is built' },
  ear: { name: 'Ear Training', tagline: 'Hear it, name it, sing it' },
  rhythm: { name: 'Rhythm', tagline: 'Time, feel and subdivision' },
  songwriting: { name: 'Songwriting', tagline: 'Progressions, melody, lyrics, form' },
};
