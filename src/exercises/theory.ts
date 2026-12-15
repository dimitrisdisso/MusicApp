import { family, opts, choice, pick, shuffle, sample, int } from './util';
import type { ExerciseDef, BuildTask, QuizQuestion } from './types';
import {
  N, Note, noteName, pcOf, spellScale, spellChord, transpose, INTERVALS, SCALES, CHORD_TYPES, noteToMidi, CIRCLE_MAJOR, majorKeySignature, minorKeySignature,
  signatureLabel, relativeMinor, majorTonicForSignature, diatonicChords, chordName, chordFromNumeral, KeyDef, MODE_KEYS, mod, midiName, intervalBySemis, LETTERS,
} from '@/music/theory';
import { together, seq } from './cues';

const ALL_ROOTS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'].map(N);
const EASY_ROOTS = ['C', 'G', 'D', 'F', 'Bb'].map(N);
const NATURALS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].map(N);

const keyLabel = (n: Note) => noteName(n);

/** Ascending MIDI line through the given pitch classes starting at `start`, optionally closing on the octave. */
function ascend(pcs: number[], start: number, closeOctave = false): number[] {
  const out = [start];
  for (const pc of pcs.slice(1)) {
    let m = out[out.length - 1] + 1;
    while (mod(m, 12) !== pc) m++;
    out.push(m);
  }
  if (closeOctave) out.push(start + 12);
  return out;
}

function scaleTask(root: Note, scaleKey: string, from = 60): BuildTask {
  const notes = spellScale(root, scaleKey);
  return {
    prompt: `Build the ${noteName(root)} ${SCALES[scaleKey].name.toLowerCase()} scale`,
    hint: `Formula: ${SCALES[scaleKey].formula.map(([, s]) => s).join(' – ')} semitones from the root`,
    answerPcs: notes.map(pcOf),
    from,
    to: from + 12,
    locked: [noteToMidi(root, 4) - (noteToMidi(root, 4) < from ? -12 : 0)],
    audio: seq(ascend(notes.map(pcOf), noteToMidi(root, 4), true), 0.28, 0.02),
    explain: notes.map(noteName).join(' '),
  };
}

function chordTask(root: Note, type: string): BuildTask {
  const ns = spellChord({ root, type });
  const rm = noteToMidi(root, 4);
  return {
    prompt: `Build ${noteName(root)}${CHORD_TYPES[type].symbol} (${CHORD_TYPES[type].name})`,
    hint: `Intervals above the root: ${CHORD_TYPES[type].formula.map(([, s]) => intervalBySemis(s % 12 || (s === 12 ? 12 : 0)).short).join(' · ')}`,
    answerPcs: ns.map(pcOf),
    from: rm - 2,
    to: rm + 14,
    locked: [rm],
    audio: together(CHORD_TYPES[type].formula.map(([, s]) => rm + s), 1.4),
    explain: ns.map(noteName).join(' – '),
  };
}

export const THEORY: ExerciseDef[] = [
  ...family('th-notes', 'theory', 'notes', { instructions: ['A key on the piano lights up.', 'Choose its note name.', 'Black keys have two names — each answer shows both.'], minutes: 3 }, [
    {
      level: 1, title: 'Name the White Keys', summary: 'Find every natural note on the keyboard.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const m = 60 + pick(r, [0, 2, 4, 5, 7, 9, 11]) + (r() < 0.4 ? 12 : 0) - (r() < 0.2 ? 12 : 0);
        const name = midiName(m, false);
        const o = opts(r, name, ['C', 'D', 'E', 'F', 'G', 'A', 'B']);
        return choice({ prompt: 'Which note is lit?', visual: { type: 'piano', highlight: [m], from: 48, to: 76 }, ...o, audio: seq([m], 0.8) });
      }) }),
    },
    {
      level: 2, title: 'Sharps, Flats & Enharmonics', summary: 'Black keys and notes with two names.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const pcs = [1, 3, 6, 8, 10];
        const both = ['C♯ / D♭', 'D♯ / E♭', 'F♯ / G♭', 'G♯ / A♭', 'A♯ / B♭'];
        const i = int(r, 0, 4);
        if (r() < 0.5) {
          const m = 60 + pcs[i];
          const o = opts(r, both[i], both);
          return choice({ prompt: 'Which black key is lit?', visual: { type: 'piano', highlight: [m], from: 48, to: 76 }, ...o, audio: seq([m], 0.8) });
        }
        const names = ['C♯', 'D♯', 'F♯', 'G♯', 'A♯'];
        const flats = ['D♭', 'E♭', 'G♭', 'A♭', 'B♭'];
        const o = opts(r, flats[i], flats);
        return choice({ prompt: `${names[i]} is the same pitch as…`, ...o, visual: { type: 'piano', highlight: [60 + pcs[i]], from: 48, to: 76 }, explain: `${names[i]} and ${flats[i]} are enharmonic: same key, different spelling.` });
      }) }),
    },
  ]),

  ...family('th-int-build', 'theory', 'intervals', { instructions: ['Read the instruction.', 'Tap the key that sits the right distance above the locked root.', 'Press Check — the interval will play.'], minutes: 4 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Build Intervals', 'Build Any Interval', 'Compound & Altered Intervals'][lvl - 1],
      summary: ['Seconds, thirds, fourths, fifths, octaves.', 'Every interval within the octave, from any root.', 'Tritones, sixths, sevenths from tricky roots.'][lvl - 1],
      build: (r: any) => {
        const roots = lvl === 1 ? NATURALS : ALL_ROOTS;
        const pool = lvl === 1 ? INTERVALS.filter((i) => [2, 4, 5, 7, 12].includes(i.semis)) : lvl === 2 ? INTERVALS.slice(1) : INTERVALS.filter((i) => [1, 6, 8, 9, 10, 11].includes(i.semis));
        return { type: 'build' as const, tasks: Array.from({ length: 8 }, () => {
          const root = pick(r, roots);
          const iv = pick(r, pool);
          const top = transpose(root, iv.deg, iv.semis);
          const rm = noteToMidi(root, 4);
          return {
            prompt: `Build a ${iv.name} above ${noteName(root)}`,
            hint: `${iv.semis} semitones up — it will be spelled ${noteName(top)}`,
            answerPcs: [pcOf(root), pcOf(top)],
            from: rm - 2, to: rm + 14, locked: [rm],
            audio: together([rm, rm + iv.semis], 1.2),
            explain: `${noteName(root)} → ${noteName(top)} is a ${iv.name} (${iv.semis} semitones).`,
          };
        }) };
      },
    })),
  ]),

  ...family('th-int-name', 'theory', 'intervals', { instructions: ['Two keys are lit.', 'Count the semitones between them.', 'Name the interval.'], minutes: 3 }, [
    {
      level: 1, title: 'Name the Interval', summary: 'Recognise common intervals on the keyboard.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const iv = pick(r, INTERVALS.filter((i) => [2, 3, 4, 5, 7, 12].includes(i.semis)));
        const lo = 55 + int(r, 0, 9);
        const o = opts(r, iv.name, INTERVALS.filter((i) => [2, 3, 4, 5, 7, 12].includes(i.semis)).map((i) => i.name), 4);
        return choice({ prompt: 'What interval is this?', visual: { type: 'piano', highlight: [lo, lo + iv.semis], from: 52, to: 76 }, ...o, audio: together([lo, lo + iv.semis], 1) });
      }) }),
    },
    {
      level: 2, title: 'Name Any Interval', summary: 'All twelve intervals, spelled correctly.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const root = pick(r, ALL_ROOTS);
        const iv = pick(r, INTERVALS.slice(1));
        const top = transpose(root, iv.deg, iv.semis);
        const o = opts(r, iv.name, INTERVALS.slice(1).map((i) => i.name), 4);
        return choice({ prompt: `${noteName(root)} up to ${noteName(top)} is a…`, visual: { type: 'big', text: `${noteName(root)} → ${noteName(top)}`, sub: 'count letters, then semitones' }, ...o, explain: `${iv.semis} semitones, ${iv.deg}${['', '', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th'][iv.deg] ?? 'th'} generic size → ${iv.name}.` });
      }) }),
    },
  ]),

  ...family('th-scale', 'theory', 'scales', { instructions: ['Tap every note of the scale on the keyboard.', 'The root is locked.', 'Check: the scale plays back and the correct spelling is shown.'], minutes: 5 }, [
    { level: 1, title: 'Major Scales: Easy Keys', summary: 'Build C, G, D, F and B♭ major.',
      build: (r) => ({ type: 'build', tasks: sample(r, EASY_ROOTS, 4).map((root) => scaleTask(root, 'major')) }) },
    { level: 2, title: 'Major Scales: All Keys', summary: 'Every major key, with the right spelling.',
      build: (r) => ({ type: 'build', tasks: sample(r, ALL_ROOTS, 5).map((root) => scaleTask(root, 'major')) }) },
    { level: 2, title: 'Minor Scales', summary: 'Natural, harmonic and melodic minor.',
      build: (r) => ({ type: 'build', tasks: Array.from({ length: 5 }, () => scaleTask(pick(r, ALL_ROOTS), pick(r, ['minor', 'harmonicMinor', 'melodicMinor']))) }) },
    { level: 3, title: 'Exotic Scale Workout', summary: 'Pentatonics, blues and every minor flavour.',
      build: (r) => ({ type: 'build', tasks: Array.from({ length: 6 }, () => scaleTask(pick(r, ALL_ROOTS), pick(r, ['majorPentatonic', 'minorPentatonic', 'blues', 'harmonicMinor', 'melodicMinor']))) }) },
  ]),

  ...family('th-key', 'theory', 'keys', { instructions: ['Look at the key signature or the question.', 'Pick the matching answer.'], minutes: 3 }, [
    { level: 1, title: 'How Many Sharps or Flats?', summary: 'Key signatures for the friendliest keys.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const sig = int(r, -3, 3);
        const t = majorTonicForSignature(sig);
        const o = opts(r, signatureLabel(sig), [-3, -2, -1, 0, 1, 2, 3].map(signatureLabel), 4);
        return choice({ prompt: `How many sharps or flats in ${noteName(t)} major?`, visual: { type: 'keysig', sig }, ...o, explain: `${noteName(t)} major has ${signatureLabel(sig)}.` });
      }) }) },
    { level: 2, title: 'Read the Key Signature', summary: 'Name the major key from its signature.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const sig = int(r, -6, 6);
        const t = majorTonicForSignature(sig);
        const pool = Array.from({ length: 13 }, (_, i) => noteName(majorTonicForSignature(i - 6)) + ' major');
        const o = opts(r, noteName(t) + ' major', pool, 4);
        return choice({ prompt: 'This key signature belongs to…', visual: { type: 'keysig', sig }, ...o, explain: `Last sharp is the 7th degree; last flat is the 4th degree (or the second-to-last flat names the key).` });
      }) }) },
    { level: 3, title: 'Minor Keys & Relatives', summary: 'Relative minors and tricky signatures.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const sig = int(r, -7, 7);
        const t = majorTonicForSignature(sig);
        const mn = relativeMinor(t);
        const pool = Array.from({ length: 15 }, (_, i) => noteName(relativeMinor(majorTonicForSignature(i - 7))) + ' minor');
        const o = opts(r, noteName(mn) + ' minor', pool, 4);
        return choice({ prompt: `Relative minor of ${noteName(t)} major?`, visual: { type: 'keysig', sig, minor: true }, ...o, explain: `Go down a minor third: ${noteName(t)} → ${noteName(mn)}. Minor keys share the signature (${signatureLabel(minorKeySignature(mn))}).` });
      }) }) },
  ]),

  ...family('th-circle', 'theory', 'keys', { instructions: ['Use the circle of fifths shown above.', 'Clockwise = up a fifth (add a sharp).', 'Counter-clockwise = up a fourth (add a flat).'], minutes: 3 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Circle of Fifths: Neighbours', 'Circle of Fifths: Relatives', 'Circle of Fifths: Dominants & Chains'][lvl - 1],
      summary: ['Find the key a fifth above or below.', 'Relative minors and parallel keys.', 'Dominant chains and key distance.'][lvl - 1],
      build: (r: any) => ({ type: 'quiz' as const, questions: Array.from({ length: 10 }, (): QuizQuestion => {
        const i = int(r, 0, 11);
        const k = CIRCLE_MAJOR[i];
        const up = CIRCLE_MAJOR[(i + 1) % 12];
        const down = CIRCLE_MAJOR[(i + 11) % 12];
        const names = CIRCLE_MAJOR.map((x) => noteName(x));
        if (lvl === 1) {
          const dir = r() < 0.5;
          const ans = dir ? up : down;
          const o = opts(r, noteName(ans), names);
          return choice({ prompt: `Which key is a perfect ${dir ? 'fifth above' : 'fourth above'} ${noteName(k)}?`, visual: { type: 'circle', highlight: [i] }, ...o, explain: `${noteName(k)} → ${noteName(ans)}: ${dir ? 'one step clockwise' : 'one step counter-clockwise'}.` });
        }
        if (lvl === 2) {
          const rel = relativeMinor(k);
          const o = opts(r, noteName(rel) + 'm', CIRCLE_MAJOR.map((x) => noteName(relativeMinor(x)) + 'm'));
          return choice({ prompt: `Relative minor of ${noteName(k)} major?`, visual: { type: 'circle', highlight: [i] }, ...o, explain: `Same signature (${signatureLabel(majorKeySignature(k))}), minor tonic a minor third below.` });
        }
        const steps = int(r, 2, 4);
        const tgt = CIRCLE_MAJOR[(i + steps) % 12];
        const o = opts(r, noteName(tgt), names);
        return choice({ prompt: `Start on ${noteName(k)}. Move up a fifth ${steps} times. Where do you land?`, visual: { type: 'circle', highlight: [i] }, ...o, explain: `${steps} steps clockwise from ${noteName(k)} = ${noteName(tgt)} (${signatureLabel(majorKeySignature(tgt))}).` });
      }) }),
    })),
  ]),

  ...family('th-triad', 'theory', 'chords', { instructions: ['Stack thirds above the root.', 'Tap the chord tones on the keyboard.', 'Check to hear the chord.'], minutes: 4 }, [
    { level: 1, title: 'Major & Minor Triads', summary: 'Build the two most common chords.',
      build: (r) => ({ type: 'build', tasks: Array.from({ length: 8 }, () => chordTask(pick(r, ALL_ROOTS), pick(r, ['maj', 'min']))) }) },
    { level: 2, title: 'All Four Triads', summary: 'Major, minor, diminished and augmented.',
      build: (r) => ({ type: 'build', tasks: Array.from({ length: 8 }, () => chordTask(pick(r, ALL_ROOTS), pick(r, ['maj', 'min', 'dim', 'aug', 'sus2', 'sus4']))) }) },
  ]),
  ...family('th-seventh', 'theory', 'chords', { instructions: ['Add the seventh to a triad.', 'Tap all four chord tones.', 'Compare how each quality sounds when it plays back.'], minutes: 5 }, [
    { level: 2, title: 'Seventh Chords', summary: 'Major 7, dominant 7 and minor 7.',
      build: (r) => ({ type: 'build', tasks: Array.from({ length: 6 }, () => chordTask(pick(r, ALL_ROOTS), pick(r, ['maj7', 'dom7', 'min7']))) }) },
    { level: 3, title: 'Advanced Sevenths', summary: 'Half-diminished, diminished and minor-major 7ths.',
      build: (r) => ({ type: 'build', tasks: Array.from({ length: 6 }, () => chordTask(pick(r, ALL_ROOTS), pick(r, ['m7b5', 'dim7', 'mMaj7', 'maj7', 'dom7', 'add9']))) }) },
  ]),

  ...family('th-chord-name', 'theory', 'chords', { instructions: ['Chord tones are lit on the keyboard.', 'Work out the root and quality.'], minutes: 3 }, [
    ...[1, 2].map((lvl) => ({
      level: lvl as 1 | 2,
      title: lvl === 1 ? 'Name That Triad' : 'Name That Chord',
      summary: lvl === 1 ? 'Major or minor, and which root.' : 'Triads and sevenths from the keyboard shape.',
      build: (r: any) => {
        const types = lvl === 1 ? ['maj', 'min'] : ['maj', 'min', 'dim', 'aug', 'maj7', 'dom7', 'min7'];
        return { type: 'quiz' as const, questions: Array.from({ length: 10 }, () => {
          const root = pick(r, lvl === 1 ? NATURALS : ALL_ROOTS);
          const type = pick(r, types);
          const rm = noteToMidi(root, 4);
          const name = chordName({ root, type });
          const pool = types.map((t) => chordName({ root, type: t }));
          const wrongRoots = shuffle(r, ALL_ROOTS).slice(0, 2).map((x) => chordName({ root: x, type }));
          const o = opts(r, name, [...pool, ...wrongRoots], 4);
          return choice({ prompt: 'Which chord is lit?', visual: { type: 'piano', highlight: CHORD_TYPES[type].formula.map(([, s]) => rm + s), from: rm - 4, to: rm + 20 }, audio: together(CHORD_TYPES[type].formula.map(([, s]) => rm + s), 1.2), ...o, explain: `${spellChord({ root, type }).map(noteName).join(' – ')}` });
        }) };
      },
    })),
  ]),

  ...family('th-mode', 'theory', 'modes', { instructions: ['Modes are scales built on each degree of the major scale.', 'Build or identify each one.'], minutes: 5 }, [
    { level: 2, title: 'Build the Modes', summary: 'Dorian, Mixolydian, Lydian and friends from a given root.',
      build: (r) => ({ type: 'build', tasks: Array.from({ length: 6 }, () => scaleTask(pick(r, ['C', 'D', 'E', 'G', 'A', 'F'].map(N)), pick(r, ['dorian', 'mixolydian', 'lydian', 'phrygian']))) }) },
    { level: 3, title: 'Name the Mode', summary: 'Identify a mode from its notes and colour tones.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const mk = pick(r, MODE_KEYS.filter((m) => m !== 'major'));
        const root = pick(r, ALL_ROOTS);
        const notes = spellScale(root, mk);
        const pool = MODE_KEYS.map((m) => SCALES[m].name.split(' ')[0]);
        const answer = SCALES[mk].name.split(' ')[0];
        const o = opts(r, answer, pool, 4);
        return choice({ prompt: 'Which mode is this?', visual: { type: 'big', text: notes.map(noteName).join(' '), sub: `starting on ${noteName(root)}` }, ...o, explain: `Compared with major: ${SCALES[mk].formula.map(([, s], i) => (s !== SCALES.major.formula[i][1] ? `${['1', '2', '3', '4', '5', '6', '7'][i]}${s < SCALES.major.formula[i][1] ? '♭' : '♯'}` : null)).filter(Boolean).join(', ') || 'no alterations'}.` });
      }) }) },
  ]),

  ...family('th-harmony', 'theory', 'harmony', { instructions: ['Every note of a scale can carry a chord.', 'Answer using the key shown.'], minutes: 4 }, [
    { level: 1, title: 'Chords in the Key (I IV V)', summary: 'The three primary chords of any key.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const root = pick(r, EASY_ROOTS.concat(['A', 'E'].map(N)));
        const key: KeyDef = { tonic: root, mode: 'major' };
        const num = pick(r, ['I', 'IV', 'V']);
        const ans = chordName(chordFromNumeral(key, num));
        const pool = ['I', 'ii', 'iii', 'IV', 'V', 'vi'].map((x) => chordName(chordFromNumeral(key, x)));
        const o = opts(r, ans, pool);
        return choice({ prompt: `In ${noteName(root)} major, the ${num} chord is…`, visual: { type: 'big', text: `${noteName(root)} major`, sub: spellScale(root, 'major').map(noteName).join(' ') }, ...o });
      }) }) },
    { level: 2, title: 'Diatonic Chords', summary: 'Chord quality and numerals on every scale degree.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const root = pick(r, ALL_ROOTS);
        const key: KeyDef = { tonic: root, mode: pick(r, ['major', 'major', 'minor'] as const) };
        const ch = diatonicChords(key, 3);
        const i = int(r, 0, 6);
        if (r() < 0.5) {
          const o = opts(r, chordName(ch[i]), ch.map(chordName));
          return choice({ prompt: `In ${noteName(root)} ${key.mode}, which chord is ${ch[i].numeral}?`, ...o });
        }
        const o = opts(r, ch[i].numeral, ch.map((c) => c.numeral));
        return choice({ prompt: `In ${noteName(root)} ${key.mode}, ${chordName(ch[i])} is…`, ...o, explain: `Degree ${i + 1}: ${chordName(ch[i])}` });
      }) }) },
    { level: 3, title: 'Seventh-Chord Harmony', summary: 'Diatonic seventh chords and their functions.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 10 }, () => {
        const root = pick(r, ALL_ROOTS);
        const key: KeyDef = { tonic: root, mode: 'major' };
        const ch = diatonicChords(key, 4);
        const i = int(r, 0, 6);
        const typeNames: Record<string, string> = { maj7: 'major 7th', dom7: 'dominant 7th', min7: 'minor 7th', m7b5: 'half-diminished' };
        const o = opts(r, typeNames[ch[i].type], Object.values(typeNames));
        return choice({ prompt: `In ${noteName(root)} major, the seventh chord on degree ${i + 1} (${chordName(ch[i])}) is…`, ...o, explain: `${chordName(ch[i])} = ${spellChord(ch[i]).map(noteName).join(' ')}` });
      }) }) },
  ]),

  ...family('th-roman', 'theory', 'progressions', { instructions: ['Convert between chord names and roman numerals.', 'Uppercase = major, lowercase = minor.'], minutes: 4 }, [
    { level: 2, title: 'Roman Numerals', summary: 'Translate progressions into numerals.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 8 }, () => {
        const root = pick(r, ALL_ROOTS);
        const key: KeyDef = { tonic: root, mode: 'major' };
        const progs = [['I', 'vi', 'IV', 'V'], ['I', 'IV', 'V', 'I'], ['vi', 'IV', 'I', 'V'], ['I', 'V', 'vi', 'IV'], ['ii', 'V', 'I', 'I'], ['I', 'iii', 'IV', 'V']];
        const p = pick(r, progs);
        const text = p.map((n) => chordName(chordFromNumeral(key, n))).join('  ');
        const o = opts(r, p.join(' – '), progs.map((x) => x.join(' – ')));
        return choice({ prompt: `In ${noteName(root)} major: ${text}`, visual: { type: 'big', text, sub: `key of ${noteName(root)} major` }, ...o });
      }) }) },
    { level: 3, title: 'Borrowed & Secondary Chords', summary: 'Spot ♭VII, iv, V/V and friends.',
      build: (r) => ({ type: 'quiz', questions: Array.from({ length: 8 }, () => {
        const root = pick(r, ALL_ROOTS);
        const key: KeyDef = { tonic: root, mode: 'major' };
        const items: [string, string, string][] = [
          ['bVII', 'borrowed from the parallel minor (Mixolydian colour)', ''],
          ['iv', 'minor four, borrowed from the parallel minor', ''],
          ['bVI', 'borrowed from the parallel minor', ''],
        ];
        const [num, why] = pick(r, items);
        const c = chordName(chordFromNumeral(key, num));
        const o = opts(r, num, ['bVII', 'iv', 'bVI', 'vi', 'VII', 'IV']);
        return choice({ prompt: `In ${noteName(root)} major, ${c} is numbered…`, ...o, explain: `${num}: ${why}.` });
      }) }) },
  ]),

  ...family('th-prog', 'theory', 'progressions', { instructions: ['Each progression has a missing chord.', 'Choose the one that completes the harmonic story.'], minutes: 3 }, [
    ...[1, 2, 3].map((lvl) => ({
      level: lvl as 1 | 2 | 3,
      title: ['Complete the Progression', 'Cadences & Function', 'Jazz & Modal Progressions'][lvl - 1],
      summary: ['Fill in the last chord of familiar loops.', 'Authentic, plagal, half and deceptive cadences.', 'ii–V–I, turnarounds and modal vamps.'][lvl - 1],
      build: (r: any) => {
        const banks: Record<number, { p: string[]; ans: string; pool: string[]; why: string }[]> = {
          1: [
            { p: ['I', 'IV', 'V'], ans: 'I', pool: ['I', 'ii', 'iii', 'vi'], why: 'V resolves home to I.' },
            { p: ['I', 'vi', 'IV'], ans: 'V', pool: ['V', 'ii', 'iii', 'I'], why: 'I–vi–IV–V is the classic ’50s loop.' },
            { p: ['vi', 'IV', 'I'], ans: 'V', pool: ['V', 'ii', 'iii', 'vi'], why: 'Pop loop vi–IV–I–V.' },
            { p: ['I', 'V', 'vi'], ans: 'IV', pool: ['IV', 'ii', 'iii', 'I'], why: 'I–V–vi–IV: the most-used pop progression.' },
          ],
          2: [
            { p: ['IV', 'I'], ans: 'plagal', pool: ['plagal', 'authentic', 'half', 'deceptive'], why: 'IV → I is the plagal (“Amen”) cadence.' },
            { p: ['V', 'I'], ans: 'authentic', pool: ['plagal', 'authentic', 'half', 'deceptive'], why: 'V → I is the authentic cadence.' },
            { p: ['I', 'V'], ans: 'half', pool: ['plagal', 'authentic', 'half', 'deceptive'], why: 'Ending on V is a half cadence.' },
            { p: ['V', 'vi'], ans: 'deceptive', pool: ['plagal', 'authentic', 'half', 'deceptive'], why: 'V → vi delivers a surprise: deceptive cadence.' },
          ],
          3: [
            { p: ['ii7', 'V7'], ans: 'Imaj7', pool: ['Imaj7', 'IVmaj7', 'vi7', 'iii7'], why: 'ii–V–I is the backbone of jazz harmony.' },
            { p: ['I', 'bVII', 'IV'], ans: 'I', pool: ['I', 'V', 'vi', 'ii'], why: 'Mixolydian vamp: I–♭VII–IV–I.' },
            { p: ['Imaj7', 'vi7', 'ii7'], ans: 'V7', pool: ['V7', 'iii7', 'IVmaj7', 'bII'], why: 'I–vi–ii–V turnaround.' },
            { p: ['i', 'VI', 'VII'], ans: 'i', pool: ['i', 'iv', 'v', 'III'], why: 'Natural-minor “Aeolian” loop: i–VI–VII–i.' },
          ],
        };
        const bank = banks[lvl];
        return { type: 'quiz' as const, questions: Array.from({ length: 8 }, () => {
          const root = pick(r, ['C', 'G', 'D', 'A', 'F', 'Bb', 'E'].map(N));
          const it = pick(r, bank);
          const key: KeyDef = { tonic: root, mode: it.p[0] === 'i' ? 'minor' : 'major' };
          const name = (n: string) => { try { return chordName(chordFromNumeral(key, n)); } catch { return n; } };
          if (lvl === 2) {
            const text = `${noteName(root)} major: ${it.p.map(name).join(' → ')}`;
            const o = opts(r, it.ans, it.pool);
            return choice({ prompt: `${text} — which cadence?`, ...o, explain: it.why });
          }
          const shown = it.p.map(name).join(' – ');
          const o = opts(r, it.ans, it.pool);
          return choice({ prompt: `${noteName(root)}: ${shown} – ?`, visual: { type: 'big', text: `${shown} – ?`, sub: `${noteName(root)} ${key.mode}  ·  ${it.p.join(' – ')} – ?` }, ...o, explain: it.why });
        }) };
      },
    })),
  ]),
];
void LETTERS; void mod;
