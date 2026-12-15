import type { Discipline, Level } from './types';

export interface AssessmentStage {
  level: Level;
  exerciseId: string;
  items: number; // trim length
}
export interface AssessmentDef {
  discipline: Discipline;
  title: string;
  blurb: string;
  minutes: number;
  needsMic: boolean;
  /** Optional unscored calibration run first (e.g. vocal range). */
  calibration?: { exerciseId: string };
  stages: AssessmentStage[];
}

export const ASSESSMENTS: Record<Discipline, AssessmentDef> = {
  vocals: {
    discipline: 'vocals', title: 'Singing Placement', needsMic: true, minutes: 5,
    blurb: 'We find your comfortable range, then test pitch matching at three levels of precision.',
    calibration: { exerciseId: 'vo-range-1' },
    stages: [
      { level: 1, exerciseId: 'vo-match-1', items: 4 },
      { level: 2, exerciseId: 'vo-match-2', items: 5 },
      { level: 3, exerciseId: 'vo-match-3', items: 5 },
    ],
  },
  guitar: {
    discipline: 'guitar', title: 'Guitar Placement', needsMic: true, minutes: 6,
    blurb: 'Open strings, a pentatonic box, then a bend — each judged from your guitar’s sound.',
    stages: [
      { level: 1, exerciseId: 'gt-tune-1', items: 4 },
      { level: 2, exerciseId: 'gt-scale-2', items: 6 },
      { level: 3, exerciseId: 'gt-bend-3', items: 3 },
    ],
  },
  theory: {
    discipline: 'theory', title: 'Theory Placement', needsMic: false, minutes: 4,
    blurb: 'Note names, diatonic chords, then seventh-chord harmony.',
    stages: [
      { level: 1, exerciseId: 'th-notes-1', items: 6 },
      { level: 2, exerciseId: 'th-harmony-2', items: 6 },
      { level: 3, exerciseId: 'th-harmony-3', items: 5 },
    ],
  },
  ear: {
    discipline: 'ear', title: 'Ear Training Placement', needsMic: false, minutes: 4,
    blurb: 'Intervals, chord qualities, then chord progressions by ear. Headphones recommended.',
    stages: [
      { level: 1, exerciseId: 'ea-int-1', items: 6 },
      { level: 2, exerciseId: 'ea-chord-2', items: 6 },
      { level: 3, exerciseId: 'ea-prog-3', items: 5 },
    ],
  },
  rhythm: {
    discipline: 'rhythm', title: 'Rhythm Placement', needsMic: false, minutes: 4,
    blurb: 'Steady beat, eighth-note subdivisions, then syncopation. Tap on the pad.',
    stages: [
      { level: 1, exerciseId: 'rh-beat-1', items: 2 },
      { level: 2, exerciseId: 'rh-sub-2', items: 2 },
      { level: 3, exerciseId: 'rh-sync-3', items: 2 },
    ],
  },
  songwriting: {
    discipline: 'songwriting', title: 'Songwriting Placement', needsMic: false, minutes: 8,
    blurb: 'Three short writing tasks: a progression, a bridge and a harmonic colour move.',
    stages: [
      { level: 1, exerciseId: 'sw-prog-1', items: 1 },
      { level: 2, exerciseId: 'sw-bridge-2', items: 1 },
      { level: 3, exerciseId: 'sw-harm-3', items: 1 },
    ],
  },
};

export interface PlacementResult {
  level: Level;
  rating: number; // 0..100
  stageScores: number[];
}

/** Turn per-stage scores into a starting level + rating. Missing stages count as 0. */
export function placementFrom(scores: (number | null)[]): PlacementResult {
  const [s1, s2, s3] = [0, 1, 2].map((i) => scores[i] ?? 0);
  let level: Level = 1;
  if (s1 >= 75) level = 2;
  if (level === 2 && s2 >= 70) level = 3;
  const rating = Math.round(s1 * 0.2 + s2 * 0.35 + s3 * 0.45);
  return { level, rating, stageScores: [s1, s2, s3] };
}
