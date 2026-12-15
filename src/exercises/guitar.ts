import { family, opts, choice, pick, int, shuffle, sample } from './util';
import type { ExerciseDef, PitchStep, PitchSession, TapSession } from './types';
import { N, noteToMidi, scaleMidi, fretPositions, fretMidi, midiName, pcOf, OPEN_CHORD_SHAPES, shapeMidi, STANDARD_TUNING, STRING_NAMES, mod, SCALES, transpose, spellScale, noteName } from '@/music/theory';
import { strum, arpeggio } from './cues';

export interface FretPos { string: number; fret: number }

/** Choose a playable position for each note within a hand position starting at `minFret`. */
export function guitarPath(midis: number[], minFret: number, span = 4): FretPos[] {
  return midis.map((m) => {
    const cands = fretPositions(m, 17);
    const inPos = cands.filter((c) => c.fret >= minFret && c.fret <= minFret + span);
    if (inPos.length) return inPos.reduce((a, b) => (b.string < a.string ? b : a));
    return cands.reduce((a, b) => (Math.abs(b.fret - minFret) < Math.abs(a.fret - minFret) ? b : a));
  });
}

const stringLabel = (p: FretPos) => `string ${6 - p.string} · ${p.fret === 0 ? 'open' : 'fret ' + p.fret}`;

function gtr(over: Partial<PitchSession> & { steps: PitchStep[] }): PitchSession {
  return { type: 'pitch', instrument: 'guitar', tolerance: 30, octaveAgnostic: false, reference: false, ...over };
}

const noteStep = (m: number, p: FretPos, ms = 900, extra: Partial<PitchStep> = {}): PitchStep => ({ kind: 'hold', midi: m, ms, label: midiName(m, false), sub: stringLabel(p), fret: [p], ...extra });

function micTap(over: Partial<TapSession> & Pick<TapSession, 'bpm' | 'user'>): TapSession {
  return { type: 'tap', beatsPerBar: 4, bars: 2, rounds: 3, gridDiv: 2, input: 'mic', tolMs: 110, click: true, ...over };
}

function riff(r: any, rootName: string, scaleKey: string, rootOct: number, minFret: number, bars: number, bpm: number, density: 'low' | 'mid' | 'high'): PitchSession {
  const pool = scaleMidi(N(rootName), scaleKey, rootOct, 2);
  const durs = density === 'low' ? [1, 1, 2] : density === 'mid' ? [0.5, 0.5, 1, 1, 2] : [0.5, 0.5, 0.5, 1, 0.5];
  const steps: PitchStep[] = [];
  let idx = int(r, 0, 2);
  for (let b = 0; b < bars; b++) {
    let left = 4;
    while (left > 0) {
      const d = Math.min(left, pick(r, durs));
      idx = Math.max(0, Math.min(pool.length - 1, idx + int(r, -2, 2)));
      const m = pool[idx];
      const p = guitarPath([m], minFret)[0];
      steps.push({ ...noteStep(m, p, (d * 60000) / bpm), beats: d });
      left -= d;
    }
  }
  return gtr({ steps, paced: { bpm }, tolerance: 38 });
}

export const GUITAR: ExerciseDef[] = [
  ...family('gt-fret', 'guitar', 'fretboard', { instructions: ['A dot marks a spot on the fretboard (low E string at the bottom).', 'Name the note.'], minutes: 3 }, [
    { level: 1, title: 'Fretboard: First Five Frets', summary: 'Natural notes near the nut.', build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
      const s = int(r, 0, 5);
      let f = int(r, 0, 5);
      while ([1, 3, 6, 8, 10].includes(mod(STANDARD_TUNING[s] + f, 12))) f = int(r, 0, 5);
      const name = midiName(fretMidi(s, f), false);
      const o = opts(r, name, ['C', 'D', 'E', 'F', 'G', 'A', 'B']);
      return choice({ prompt: `String ${6 - s}, ${f === 0 ? 'open' : 'fret ' + f} — which note?`, visual: { type: 'fretboard', marks: [{ string: s, fret: f, label: '?' }], frets: 12 }, ...o, explain: `${STRING_NAMES[s]} string + ${f} semitones = ${name}.` });
    }) }) },
    { level: 2, title: 'Fretboard: Up to the 12th', summary: 'Sharps and flats included.', build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
      const s = int(r, 0, 5);
      const f = int(r, 0, 12);
      const name = midiName(fretMidi(s, f), false);
      const pool = Array.from({ length: 12 }, (_, i) => midiName(i, false));
      const o = opts(r, name, pool);
      return choice({ prompt: `String ${6 - s}, fret ${f} — which note?`, visual: { type: 'fretboard', marks: [{ string: s, fret: f, label: '?' }], frets: 12 }, ...o });
    }) }) },
    { level: 3, title: 'Find the Fret', summary: 'Which fret gives this note on this string?', build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
      const s = int(r, 0, 5);
      const f = int(r, 1, 12);
      const name = midiName(fretMidi(s, f), false);
      const pool = [f, f + 1, f - 1, f + 2, f - 2, f + 5].filter((x) => x > 0 && x <= 12 && x !== f).map(String);
      const o = opts(r, String(f), [String(f), ...pool], 4);
      return choice({ prompt: `On the ${STRING_NAMES[s]} string (string ${6 - s}), which fret is ${name}?`, visual: { type: 'fretboard', marks: [{ string: s, fret: 0, label: STRING_NAMES[s] }], frets: 12 }, ...o, explain: `${STRING_NAMES[s]} + ${f} semitones = ${name}.` });
    }) }) },
  ]),

  ...family('gt-tune', 'guitar', 'accuracy', { instructions: ['Pluck the open string shown and let it ring.', 'Pitch is read from the mic — tune up first if you are off!', 'Each string is scored on how close and how steady it rings.'], needs: ['mic', 'audio'], minutes: 3 }, [
    { level: 1, title: 'Open Strings in Tune', summary: 'Ring each open string and check your tuning.', build: () => gtr({ tolerance: 28, reference: true, steps: STANDARD_TUNING.map((m, s) => noteStep(m, { string: s, fret: 0 }, 1200)) }) },
    { level: 2, title: 'Clean Single Notes', summary: 'Fret notes across the neck, clean and in tune.', build: (r) => gtr({ tolerance: 24, steps: Array.from({ length: 8 }, () => { const s = int(r, 0, 5); const f = int(r, 1, 9); return noteStep(fretMidi(s, f), { string: s, fret: f }, 1000); }) }) },
    { level: 3, title: 'Pinpoint Fretting', summary: 'Tight tolerance up to the 14th fret, no reference.', build: (r) => gtr({ tolerance: 16, steps: Array.from({ length: 10 }, () => { const s = int(r, 0, 4); const f = int(r, 2, 14); return noteStep(fretMidi(s, f), { string: s, fret: f }, 900); }) }) },
  ]),

  ...family('gt-scale', 'guitar', 'scales', { instructions: ['Follow the highlighted fret, one note at a time.', 'Play each note cleanly and let it ring; the app listens for the pitch.', 'Use strict alternate picking if you can.'], needs: ['mic', 'audio'], minutes: 5 }, [
    { level: 1, title: 'A Minor Pentatonic: Box 1', summary: 'The most-played shape in rock, frets 5–8.', build: () => {
      const m = scaleMidi(N('A'), 'minorPentatonic', 2, 1);
      const path = guitarPath(m, 5, 3);
      return gtr({ reference: true, tolerance: 32, steps: m.map((x, i) => noteStep(x, path[i], 900)) });
    } },
    { level: 2, title: 'G Major Scale: Position 1', summary: 'Seven notes plus octave, open position and 2nd fret.', build: () => {
      const m = scaleMidi(N('G'), 'major', 2, 1);
      const path = guitarPath(m, 0, 4);
      return gtr({ tolerance: 28, steps: [...m, ...m.slice(0, -1).reverse()].map((x, i, arr) => noteStep(x, path[i < m.length ? i : arr.length - 1 - i + 0] ?? path[0], 800)) });
    } },
    { level: 3, title: 'Modes on the Neck: D Dorian', summary: 'Three-notes-per-string shape up the neck.', build: () => {
      const m = scaleMidi(N('D'), 'dorian', 3, 1);
      const path = guitarPath(m, 7, 4);
      return gtr({ tolerance: 24, steps: [...m, ...m.slice(0, -1).reverse()].map((x, i, arr) => noteStep(x, path[i < m.length ? i : arr.length - 1 - i] ?? path[0], 700)) });
    } },
  ]),

  ...family('gt-riff', 'guitar', 'riffs', { instructions: ['A count-in plays, then notes arrive in time with the click.', 'Pluck each note as it lights up — the app checks pitch inside each window.', 'Slow BPMs first; accuracy before speed.'], needs: ['mic', 'audio'], minutes: 5 }, [
    { level: 1, title: 'Two-Bar Rock Riff', summary: 'Quarter and half notes in E minor pentatonic.', build: (r) => riff(r, 'E', 'minorPentatonic', 2, 0, 2, 66, 'low') },
    { level: 2, title: 'Eighth-Note Riff', summary: 'Mixed eighths and quarters in A minor pentatonic.', build: (r) => riff(r, 'A', 'minorPentatonic', 2, 5, 2, 80, 'mid') },
    { level: 3, title: 'Driving Four-Bar Riff', summary: 'Dense eighth-note riff at 100 BPM.', build: (r) => riff(r, 'E', 'minorPentatonic', 2, 7, 4, 100, 'high') },
  ]),

  ...family('gt-bend', 'guitar', 'bends', { instructions: ['Fret the note shown and pluck it.', 'Push the string up to reach the target pitch and hold it.', 'The reference plays the start note, then the target.'], needs: ['mic', 'audio'], minutes: 4 }, [
    { level: 1, title: 'Half-Step Bends', summary: 'A small push — the foundation of blues phrasing.', build: (r) => gtr({ steps: Array.from({ length: 4 }, () => { const s = pick(r, [2, 3, 4]); const f = pick(r, [7, 8, 9]); const m = fretMidi(s, f); return { kind: 'bend' as const, midi: m, semis: 1, ms: 4500, label: `${midiName(m, false)} → ${midiName(m + 1, false)}`, sub: `${stringLabel({ string: s, fret: f })} · bend ½ step`, fret: [{ string: s, fret: f }] }; }) }) },
    { level: 2, title: 'Whole-Step Bends', summary: 'The classic two-semitone bend, in tune.', build: (r) => gtr({ steps: Array.from({ length: 5 }, () => { const s = pick(r, [2, 3, 4]); const f = pick(r, [5, 7, 8, 10]); const m = fretMidi(s, f); return { kind: 'bend' as const, midi: m, semis: 2, ms: 4500, label: `${midiName(m, false)} → ${midiName(m + 2, false)}`, sub: `${stringLabel({ string: s, fret: f })} · bend 1 step`, fret: [{ string: s, fret: f }] }; }) }) },
    { level: 3, title: 'Mixed Bend Challenge', summary: 'Half, whole and one-and-a-half step bends.', build: (r) => gtr({ steps: Array.from({ length: 6 }, () => { const s = pick(r, [1, 2, 3, 4]); const f = pick(r, [5, 7, 8, 10, 12]); const semis = pick(r, [1, 2, 3]); const m = fretMidi(s, f); return { kind: 'bend' as const, midi: m, semis, ms: 4500, label: `${midiName(m, false)} → ${midiName(m + semis, false)}`, sub: `${stringLabel({ string: s, fret: f })} · bend ${semis / 2} step${semis === 2 ? '' : 's'}`, fret: [{ string: s, fret: f }] }; }) }) },
  ]),

  ...family('gt-vib', 'guitar', 'vibrato', { instructions: ['Fret the note and let it ring.', 'Rock the string (or wrist) in a steady, regular oscillation.', 'You are scored on rate (cycles/second) and depth (cents).'], needs: ['mic', 'audio'], minutes: 4 }, [
    { level: 2, title: 'Even Vibrato', summary: 'Steady 5–6 Hz vibrato of moderate width.', build: (r) => gtr({ steps: Array.from({ length: 4 }, () => { const s = pick(r, [2, 3, 4]); const f = pick(r, [5, 7, 8, 9]); const m = fretMidi(s, f); return { kind: 'vibrato' as const, midi: m, ms: 3500, label: midiName(m, false), sub: stringLabel({ string: s, fret: f }), vib: { minRate: 4.5, maxRate: 6.8, minDepth: 18, maxDepth: 70 }, fret: [{ string: s, fret: f }] }; }) }) },
    { level: 3, title: 'Vibrato Dynamics', summary: 'Narrow-and-fast, then wide-and-slow.', build: () => { const m = fretMidi(1 + 1, 7); return gtr({ steps: [
      { kind: 'vibrato', midi: m, ms: 3500, label: 'Narrow & fast', sub: 'rate 6–7.5 Hz · small depth', vib: { minRate: 6, maxRate: 8, minDepth: 12, maxDepth: 38 }, fret: [{ string: 2, fret: 7 }] },
      { kind: 'vibrato', midi: m, ms: 3500, label: 'Wide & slow', sub: 'rate 4–5.5 Hz · big depth', vib: { minRate: 3.8, maxRate: 5.5, minDepth: 45, maxDepth: 110 }, fret: [{ string: 2, fret: 7 }] },
      { kind: 'vibrato', midi: m + 5, ms: 3500, label: 'Medium', sub: 'rate 5–6.5 Hz · medium depth', vib: { minRate: 4.8, maxRate: 6.5, minDepth: 25, maxDepth: 70 }, fret: [{ string: 1, fret: 7 }] },
    ] }); } },
  ]),

  ...family('gt-chordq', 'guitar', 'chords', { instructions: ['A chord diagram is shown (✕ = muted, ○ = open).', 'Name the chord.'], minutes: 3 }, [
    { level: 1, title: 'Read Open Chord Boxes', summary: 'C, A, G, E, D, Am, Em, Dm.', build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
      const keys = ['C', 'A', 'G', 'E', 'D', 'Am', 'Em', 'Dm'];
      const k = pick(r, keys);
      const o = opts(r, k, keys);
      return choice({ prompt: 'Which chord is this?', visual: { type: 'chordbox', frets: OPEN_CHORD_SHAPES[k].frets }, audio: strum(shapeMidi(OPEN_CHORD_SHAPES[k].frets)), ...o });
    }) }) },
    { level: 2, title: 'Seventh Chord Boxes', summary: 'E7, A7, D7, G7, Cmaj7, Fmaj7 vs their triads.', build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
      const keys = ['E7', 'A7', 'D7', 'G7', 'Cmaj7', 'Fmaj7', 'E', 'A', 'D', 'G', 'C'];
      const k = pick(r, keys);
      const o = opts(r, k, keys);
      return choice({ prompt: 'Which chord is this?', visual: { type: 'chordbox', frets: OPEN_CHORD_SHAPES[k].frets }, audio: strum(shapeMidi(OPEN_CHORD_SHAPES[k].frets)), ...o });
    }) }) },
  ]),

  ...family('gt-chord', 'guitar', 'chords', { instructions: ['Form the chord shown and strum all sounding strings once.', 'Etude listens to the notes (chroma analysis) — mute the ✕ strings.', 'Let it ring for about two seconds.'], needs: ['mic', 'audio'], minutes: 4 }, [
    ...[1, 2].map((lvl) => ({
      level: lvl as 1 | 2,
      title: lvl === 1 ? 'Open Chord Strums' : 'Chord Changes with Sevenths',
      summary: lvl === 1 ? 'Em, Am, C, G, D — one clean strum each.' : 'Seventh chords and quick changes.',
      build: (r: any) => {
        const keys = lvl === 1 ? ['Em', 'Am', 'C', 'G', 'D', 'E', 'A'] : ['E7', 'A7', 'D7', 'G7', 'Cmaj7', 'Fmaj7', 'Dm', 'Am'];
        const picks = sample(r, keys, lvl === 1 ? 5 : 6);
        return gtr({ chroma: true, reference: true, tolerance: 0, steps: picks.map((k) => {
          const shape = OPEN_CHORD_SHAPES[k];
          const midis = shapeMidi(shape.frets);
          return { kind: 'chord' as const, midi: midis[0], ms: 2200, label: shape.name, sub: 'strum once, let ring', pcs: [mod(midis[0], 12), ...midis.slice(1).map((m) => mod(m, 12))], shape: shape.frets };
        }) });
      },
    })),
  ]),

  ...family('gt-pick', 'guitar', 'picking', { instructions: ['Play on any open string — the mic detects every pick attack.', 'Match the pattern on the grid against the click.', 'Keep your picking motion small and relaxed.'], needs: ['mic', 'audio'], minutes: 4 }, [
    { level: 1, title: 'Alternate Picking: Eighths', summary: 'Down-up-down-up at 66 BPM.', build: () => micTap({ bpm: 66, user: Array.from({ length: 8 }, (_, i) => i / 2), tolMs: 130 }) },
    { level: 2, title: 'Gallop Picking', summary: 'Eighth + two sixteenths, the metal gallop.', build: () => micTap({ bpm: 80, user: [0, 0.5, 0.75, 1, 1.5, 1.75, 2, 2.5, 2.75, 3, 3.5, 3.75], gridDiv: 4, tolMs: 105 }) },
    { level: 3, title: 'Triplet Picking', summary: 'Even triplets, alternating pick direction.', build: () => micTap({ bpm: 76, user: Array.from({ length: 12 }, (_, i) => i / 3), gridDiv: 3, tolMs: 95 }) },
  ]),

  ...family('gt-time', 'guitar', 'timing', { instructions: ['Play steadily with the click.', 'Timing is scored on consistency — a constant mic delay is subtracted and reported.'], needs: ['mic', 'audio'], minutes: 4 }, [
    { level: 1, title: 'Play in Time: Quarters', summary: 'One strum per beat, with the click.', build: () => micTap({ bpm: 72, user: [0, 1, 2, 3], gridDiv: 1, tolMs: 130 }) },
    { level: 2, title: 'Play in Time: Syncopated', summary: 'Down on 1, up on the “and” of 2, 3 and 4.', build: () => micTap({ bpm: 84, user: [0, 1.5, 2.5, 3.5], tolMs: 110 }) },
    { level: 3, title: 'Behind the Click', summary: 'Hold the tempo through four silent bars.', build: () => micTap({ bpm: 90, user: [0, 1, 2, 3], bars: 4, rounds: 2, silentFromBar: 1, gridDiv: 1, tolMs: 100 }) },
  ]),

  ...family('gt-speed', 'guitar', 'speed', { instructions: ['Each round the tempo rises.', 'Play the grid cleanly against the click; if you lose it, relax and keep going.', 'Your top clean tempo is recorded.'], needs: ['mic', 'audio'], minutes: 5 }, [
    { level: 1, title: 'Speed Ladder: Eighths', summary: '60 BPM up in steps of 6.', build: () => micTap({ bpm: 60, bpmStep: 6, user: Array.from({ length: 8 }, (_, i) => i / 2), rounds: 4, bars: 2, tolMs: 120 }) },
    { level: 2, title: 'Speed Ladder: Sixteenths', summary: '60 BPM up in steps of 5, sixteenth notes.', build: () => micTap({ bpm: 60, bpmStep: 5, user: Array.from({ length: 16 }, (_, i) => i / 4), gridDiv: 4, rounds: 4, bars: 2, tolMs: 100 }) },
    { level: 3, title: 'Speed Ladder: Burst', summary: 'Sixteenth notes from 90 BPM in 6-BPM jumps.', build: () => micTap({ bpm: 90, bpmStep: 6, user: Array.from({ length: 16 }, (_, i) => i / 4), gridDiv: 4, rounds: 5, bars: 2, tolMs: 90 }) },
  ]),

  ...family('gt-solo', 'guitar', 'solos', { instructions: ['Short licks built from the pentatonic box.', 'Play each phrase note-for-note in time (lick), or with the bend and vibrato marked.'], needs: ['mic', 'audio'], minutes: 6 }, [
    { level: 2, title: 'Pentatonic Licks', summary: 'Classic A minor pentatonic phrases at 84 BPM.', build: (r) => riff(r, 'A', 'minorPentatonic', 3, 5, 4, 84, 'mid') },
    { level: 3, title: 'Expressive Solo Phrase', summary: 'Notes, a bend and a vibrato in one phrase.', build: () => {
      const a = fretMidi(2, 7);
      return gtr({ reference: true, tolerance: 30, steps: [
        noteStep(fretMidi(3, 5), { string: 3, fret: 5 }, 900),
        noteStep(fretMidi(3, 7), { string: 3, fret: 7 }, 900),
        { kind: 'bend', midi: a, semis: 2, ms: 4500, label: `${midiName(a, false)} → ${midiName(a + 2, false)}`, sub: 'string 4 · fret 7 · full bend', fret: [{ string: 2, fret: 7 }] },
        { kind: 'vibrato', midi: fretMidi(1, 8), ms: 3500, label: midiName(fretMidi(1, 8), false), sub: 'string 5 · fret 8 · finish with vibrato', vib: { minRate: 4.5, maxRate: 6.8, minDepth: 20, maxDepth: 80 }, fret: [{ string: 1, fret: 8 }] },
      ] });
    } },
  ]),
];
void shuffle; void noteToMidi; void pcOf; void arpeggio; void transpose; void spellScale; void noteName; void SCALES;
