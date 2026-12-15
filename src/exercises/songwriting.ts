import { family, pick, int } from './util';
import type { ExerciseDef, ProgressionCompose, MelodyCompose, LyricsCompose, StructureCompose, MelodyInput, Rule, ComposeSession } from './types';
import { KeyDef, N, chordFromNumeral, spellChord, pcOf, chordName } from '@/music/theory';
import { chordDegrees } from './composeLogic';
import { countLineSyllables, schemeScore, lastWord } from '@/music/lyrics';

const rule = <C,>(id: string, text: string, test: (c: C) => boolean, weight = 1): Rule<C> => ({ id, text, test, weight });
const MAJOR_PAL = ['I', 'ii', 'iii', 'IV', 'V', 'vi'];
const MINOR_PAL = ['i', 'ii°', 'III', 'iv', 'v', 'V', 'VI', 'VII'];
const flat = (x: string[][]) => x.flat();
const distinct = (xs: string[]) => new Set(xs).size;
const KEYS_MAJ = ['C', 'G', 'D', 'A', 'F', 'Bb'].map(N);
const KEYS_MIN = ['A', 'E', 'D', 'B', 'G'].map(N);

const prog = (brief: string, spec: Omit<ProgressionCompose, 'tool'>): ComposeSession => ({ type: 'compose', brief, spec: { tool: 'progression', ...spec } });
const mel = (brief: string, spec: Omit<MelodyCompose, 'tool'>): ComposeSession => ({ type: 'compose', brief, spec: { tool: 'melody', ...spec } });

const cmaj = (t = N('C')): KeyDef => ({ tonic: t, mode: 'major' });

export const SONGWRITING: ExerciseDef[] = [
  ...family('sw-prog', 'songwriting', 'progressions', { instructions: ['Tap a bar, then choose a chord for it.', 'Press Play to hear the progression.', 'Check tells you which goals you met — revise until they all pass.'], minutes: 5 }, [
    { level: 1, title: 'Write a Four-Chord Loop', summary: 'Build a loop that starts home and feels resolved.', build: (r) => prog('Write a four-bar loop that begins on I, uses at least three different chords, and ends on I or V.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 84, sections: [{ name: 'Loop', slots: 4, palette: MAJOR_PAL }],
      rules: [
        rule<string[][]>('start', 'Begins on I', (c) => c[0][0] === 'I'),
        rule<string[][]>('variety', 'Uses at least 3 different chords', (c) => distinct(c[0]) >= 3),
        rule<string[][]>('end', 'Ends on I or V', (c) => ['I', 'V'].includes(c[0][3])),
        rule<string[][]>('full', 'All four bars filled', (c) => c[0].every(Boolean), 2),
      ] }) },
    { level: 2, title: 'Write a Wistful Minor Progression', summary: 'Set a reflective mood with minor-key harmony.', build: (r) => prog('In a minor key, write a wistful four-bar progression: start on i, include iv or VI, and use V or v to pull back to i.', {
      key: { tonic: pick(r, KEYS_MIN), mode: 'minor' }, bpm: 76, sections: [{ name: 'Verse', slots: 4, palette: MINOR_PAL }],
      rules: [
        rule<string[][]>('start', 'Begins on i', (c) => c[0][0] === 'i'),
        rule<string[][]>('color', 'Includes iv or VI for colour', (c) => c[0].includes('iv') || c[0].includes('VI')),
        rule<string[][]>('pull', 'Includes V or v leading back', (c) => c[0].includes('V') || c[0].includes('v')),
        rule<string[][]>('nodup', 'No chord repeated three times', (c) => c[0].every((x) => c[0].filter((y) => y === x).length < 3)),
        rule<string[][]>('full', 'All four bars filled', (c) => c[0].every(Boolean), 2),
      ] }) },
    { level: 3, title: 'Jazz ii–V–I Turnaround', summary: 'Seventh chords: ii7 → V7 → Imaj7.', build: (r) => prog('Write a four-bar turnaround using seventh chords: it must contain ii7 followed directly by V7, then land on Imaj7.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 96, sections: [{ name: 'Turnaround', slots: 4, palette: ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'bVII'] }],
      rules: [
        rule<string[][]>('ii-v', 'ii7 is followed by V7', (c) => c[0].some((x, i) => x === 'ii7' && c[0][i + 1] === 'V7')),
        rule<string[][]>('resolve', 'V7 resolves to Imaj7', (c) => c[0].some((x, i) => x === 'V7' && c[0][i + 1] === 'Imaj7')),
        rule<string[][]>('only7', 'Every chord is a seventh chord (no plain triads)', (c) => c[0].every((x) => /7/.test(x))),
        rule<string[][]>('full', 'All four bars filled', (c) => c[0].every(Boolean), 2),
      ] }) },
  ]),

  ...family('sw-mel', 'songwriting', 'melody', { instructions: ['The grid is a piano roll: rows are scale degrees, columns are steps.', 'Tap a cell to place a note; tap again to remove it. One note per column.', 'Play it over the chords, then Check.'], minutes: 6 }, [
    { level: 1, title: 'Write a Hook', summary: 'A four-bar hook over I–V–vi–IV.', build: (r) => {
      const key = cmaj(pick(r, KEYS_MAJ));
      return mel('Write a hook over the chords: at least 6 notes, 4 different pitches, and end on a chord tone of the last chord.', {
        key, bpm: 90, chords: ['I', 'V', 'vi', 'IV'], stepsPerBar: 4,
        rules: [
          rule<MelodyInput>('count', 'At least 6 notes', (m) => m.notes.filter((x) => x !== null).length >= 6),
          rule<MelodyInput>('pitches', 'Uses at least 4 different pitches', (m) => new Set(m.notes.filter((x) => x !== null)).size >= 4),
          rule<MelodyInput>('end', 'Ends on a chord tone of the final chord', (m) => { const last = [...m.notes].reverse().find((x) => x !== null); return last !== undefined && last !== null && m.chordsDegrees[m.chordsDegrees.length - 1].includes(last % 7); }, 2),
          rule<MelodyInput>('leap', 'Includes at least one leap of a 4th or more', (m) => { const n = m.notes.filter((x): x is number => x !== null); return n.some((x, i) => i && Math.abs(x - n[i - 1]) >= 3); }),
        ] });
    } },
    { level: 2, title: 'Call & Response', summary: 'Bars 1–2 ask, bars 3–4 answer with the same rhythm.', build: (r) => {
      const key = cmaj(pick(r, KEYS_MAJ));
      return mel('Write a 4-bar melody where bar 3 echoes the rhythm of bar 1, mostly stepwise, ending on the tonic.', {
        key, bpm: 92, chords: ['I', 'vi', 'IV', 'V'], stepsPerBar: 4,
        rules: [
          rule<MelodyInput>('rhythm', 'Bar 3 repeats the rhythm of bar 1', (m) => [0, 1, 2, 3].every((i) => (m.notes[i] === null) === (m.notes[8 + i] === null)) && m.notes.slice(0, 4).some((x) => x !== null)),
          rule<MelodyInput>('step', 'At least 60% of moves are stepwise', (m) => { const n = m.notes.filter((x): x is number => x !== null); const mv = n.slice(1).map((x, i) => Math.abs(x - n[i])); return mv.length > 0 && mv.filter((d) => d <= 1).length / mv.length >= 0.6; }),
          rule<MelodyInput>('tonic', 'Ends on the tonic (1)', (m) => { const last = [...m.notes].reverse().find((x) => x !== null); return last === 0 || last === 7; }, 2),
          rule<MelodyInput>('count', 'At least 8 notes', (m) => m.notes.filter((x) => x !== null).length >= 8),
        ] });
    } },
    { level: 3, title: 'Syncopated Chorus Melody', summary: 'Eighth-note grid with rests and off-beat starts.', build: (r) => {
      const key = cmaj(pick(r, KEYS_MAJ));
      return mel('Over two bars of I–V, write a catchy melody that includes at least 3 rests, starts on an off-beat, and peaks on the highest note once.', {
        key, bpm: 100, chords: ['I', 'V'], stepsPerBar: 8,
        rules: [
          rule<MelodyInput>('rests', 'At least 3 rests', (m) => m.notes.filter((x) => x === null).length >= 3),
          rule<MelodyInput>('offbeat', 'First note falls on an off-beat', (m) => { const i = m.notes.findIndex((x) => x !== null); return i % 2 === 1; }),
          rule<MelodyInput>('peak', 'The highest pitch appears only once', (m) => { const n = m.notes.filter((x): x is number => x !== null); const mx = Math.max(...n); return n.filter((x) => x === mx).length === 1; }),
          rule<MelodyInput>('end', 'Final note is a chord tone of V', (m) => { const last = [...m.notes].reverse().find((x) => x !== null); return last !== undefined && last !== null && m.chordsDegrees[1].includes(last % 7); }, 2),
          rule<MelodyInput>('count', 'At least 7 notes', (m) => m.notes.filter((x) => x !== null).length >= 7),
        ] });
    } },
  ]),

  ...family('sw-lyr', 'songwriting', 'lyrics', { instructions: ['Write one line per row about the theme.', 'The counter shows syllables against the target.', 'Matching rhyme letters must rhyme.'], minutes: 6 }, [
    { level: 1, title: 'Couplets (AABB)', summary: 'Four lines, 7–9 syllables, rhymed in pairs.', build: (r) => lyr(r, 'AABB', 8, 4) },
    { level: 2, title: 'Alternating Rhyme (ABAB)', summary: 'Interleave the rhymes across four lines.', build: (r) => lyr(r, 'ABAB', 8, 4) },
    { level: 3, title: 'Ballad Verse (ABCB)', summary: 'Longer lines; only lines 2 and 4 rhyme.', build: (r) => lyr(r, 'ABCB', 10, 4) },
  ]),

  ...family('sw-struct', 'songwriting', 'structure', { instructions: ['Tap sections to add them to the timeline, tap a placed section to remove it.', 'Each section shows its length in bars; the song length updates live.'], minutes: 4 }, [
    { level: 1, title: 'Pop Song Map', summary: 'Arrange a classic verse–chorus song.', build: () => structure('Arrange a pop song: begin with an Intro or Verse, include at least two Choruses, and end with a Chorus or Outro. Keep it under 3:45.', { slots: 8, bpm: 112, budget: 225, rules: 'pop' }) },
    { level: 2, title: 'Radio Edit', summary: 'Add a Bridge in the right place, stay under 3:30.', build: () => structure('Write a radio edit under 3:30 with a Bridge placed after a Chorus (and before the final Chorus), and no section twice in a row.', { slots: 9, bpm: 120, budget: 210, rules: 'radio' }) },
    { level: 3, title: 'Build an Epic', summary: 'Pre-choruses, solo and a late bridge.', build: () => structure('Design an epic: use a Pre-Chorus before every Chorus, one Solo, one Bridge, and finish with a Chorus. Stay under 5:00.', { slots: 12, bpm: 108, budget: 300, rules: 'epic' }) },
  ]),

  ...family('sw-dev', 'songwriting', 'development', { instructions: ['Write both sections: each bar holds one chord.', 'The chorus should feel like a lift from the verse.'], minutes: 6 }, [
    { level: 2, title: 'Verse to Chorus Lift', summary: 'Write a verse and a chorus that contrasts it.', build: (r) => prog('Write a calm verse starting on I or vi, then a chorus that lifts: it must start on IV or V, end on I or V, and share at most 2 chords with the verse.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 96, sections: [{ name: 'Verse', slots: 4, palette: MAJOR_PAL }, { name: 'Chorus', slots: 4, palette: MAJOR_PAL }],
      rules: [
        rule<string[][]>('v-start', 'Verse starts on I or vi', (c) => ['I', 'vi'].includes(c[0][0])),
        rule<string[][]>('c-start', 'Chorus starts on IV or V', (c) => ['IV', 'V'].includes(c[1][0])),
        rule<string[][]>('c-end', 'Chorus ends on I or V', (c) => ['I', 'V'].includes(c[1][3])),
        rule<string[][]>('contrast', 'Chorus shares at most 2 chords with the verse', (c) => new Set(c[1].filter((x) => c[0].includes(x))).size <= 2),
        rule<string[][]>('full', 'Every bar filled', (c) => flat(c).every(Boolean), 2),
      ] }) },
    { level: 3, title: 'Verse, Pre-Chorus, Chorus', summary: 'Build tension in the pre-chorus, release in the chorus.', build: (r) => prog('The pre-chorus must end on V (tension). The chorus must start on I (release) and use IV. The verse must avoid V entirely.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 100, sections: [{ name: 'Verse', slots: 4, palette: MAJOR_PAL }, { name: 'Pre-Chorus', slots: 2, palette: MAJOR_PAL }, { name: 'Chorus', slots: 4, palette: MAJOR_PAL }],
      rules: [
        rule<string[][]>('verse-noV', 'Verse avoids V', (c) => !c[0].includes('V')),
        rule<string[][]>('pre-V', 'Pre-chorus ends on V', (c) => c[1][1] === 'V'),
        rule<string[][]>('ch-I', 'Chorus starts on I', (c) => c[2][0] === 'I'),
        rule<string[][]>('ch-IV', 'Chorus uses IV', (c) => c[2].includes('IV')),
        rule<string[][]>('full', 'Every bar filled', (c) => flat(c).every(Boolean), 2),
      ] }) },
  ]),

  ...family('sw-bridge', 'songwriting', 'bridge', { instructions: ['The verse is given. Write a bridge that sounds like somewhere new.', 'Aim for contrast, then set up the return with V.'], minutes: 5 }, [
    { level: 2, title: 'Write a Bridge', summary: 'Contrast the verse, then lead back with V.', build: (r) => prog('Write a four-bar bridge that does not begin on I, introduces at least one chord not used in the verse, and ends on V.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 94, sections: [{ name: 'Verse (given)', slots: 4, palette: MAJOR_PAL, fixed: ['I', 'vi', 'IV', 'V'] }, { name: 'Bridge', slots: 4, palette: MAJOR_PAL }],
      rules: [
        rule<string[][]>('start', 'Bridge does not begin on I', (c) => c[1][0] !== 'I'),
        rule<string[][]>('new', 'Introduces a chord not in the verse', (c) => c[1].some((x) => !c[0].includes(x))),
        rule<string[][]>('end', 'Ends on V', (c) => c[1][3] === 'V'),
        rule<string[][]>('full', 'Every bar filled', (c) => c[1].every(Boolean), 2),
      ] }) },
    { level: 3, title: 'Bridge with Borrowed Colour', summary: 'Use ♭VI, ♭VII or iv from the parallel minor.', build: (r) => prog('Write a bridge that borrows at least one chord from the parallel minor (♭VI, ♭VII or iv), starts on vi or IV, and ends on V.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 100, sections: [{ name: 'Verse (given)', slots: 4, palette: MAJOR_PAL, fixed: ['I', 'V', 'vi', 'IV'] }, { name: 'Bridge', slots: 4, palette: [...MAJOR_PAL, 'bVI', 'bVII', 'iv'] }],
      rules: [
        rule<string[][]>('borrow', 'Uses ♭VI, ♭VII or iv', (c) => c[1].some((x) => ['bVI', 'bVII', 'iv'].includes(x))),
        rule<string[][]>('start', 'Starts on vi or IV', (c) => ['vi', 'IV'].includes(c[1][0])),
        rule<string[][]>('end', 'Ends on V', (c) => c[1][3] === 'V'),
        rule<string[][]>('full', 'Every bar filled', (c) => c[1].every(Boolean), 2),
      ] }) },
  ]),

  ...family('sw-harm', 'songwriting', 'harmony', { instructions: ['Add harmonic interest beyond the basic triads.', 'Play the result — listen for how the colour chord pulls the progression.'], minutes: 5 }, [
    { level: 1, title: 'Add a Seventh', summary: 'Turn a basic progression into something warmer.', build: (r) => prog('Write a four-bar progression that uses V7 (to pull home) and at least one other seventh chord (ii7 or Imaj7 or vi7).', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 88, sections: [{ name: 'Progression', slots: 4, palette: ['I', 'Imaj7', 'ii7', 'IV', 'V7', 'vi7'] }],
      rules: [
        rule<string[][]>('v7', 'Includes V7', (c) => c[0].includes('V7')),
        rule<string[][]>('other', 'Includes another seventh chord', (c) => c[0].some((x) => ['ii7', 'Imaj7', 'vi7'].includes(x))),
        rule<string[][]>('end', 'Ends on I or Imaj7', (c) => ['I', 'Imaj7'].includes(c[0][3])),
        rule<string[][]>('full', 'All bars filled', (c) => c[0].every(Boolean), 2),
      ] }) },
    { level: 2, title: 'Borrow from the Minor', summary: 'Colour a major progression with iv or ♭VII.', build: (r) => prog('Write a progression that borrows exactly one chord from the parallel minor (iv, ♭VI or ♭VII) and still ends on I.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 86, sections: [{ name: 'Progression', slots: 4, palette: [...MAJOR_PAL, 'iv', 'bVI', 'bVII'] }],
      rules: [
        rule<string[][]>('one', 'Exactly one borrowed chord', (c) => c[0].filter((x) => ['iv', 'bVI', 'bVII'].includes(x)).length === 1),
        rule<string[][]>('end', 'Ends on I', (c) => c[0][3] === 'I'),
        rule<string[][]>('start', 'Begins on I', (c) => c[0][0] === 'I'),
        rule<string[][]>('full', 'All bars filled', (c) => c[0].every(Boolean), 2),
      ] }) },
    { level: 3, title: 'Secondary Dominants', summary: 'Tonicise ii or V with V7/ii or V7/V.', build: (r) => prog('Use a secondary dominant: V7/V must resolve directly to V, and the progression ends on I.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 96, sections: [{ name: 'Progression', slots: 5, palette: ['I', 'ii', 'IV', 'V', 'vi', 'V7/V', 'V7/ii', 'V7'] }],
      rules: [
        rule<string[][]>('sec', 'Uses V7/V and it resolves to V', (c) => c[0].some((x, i) => x === 'V7/V' && c[0][i + 1] === 'V')),
        rule<string[][]>('end', 'Ends on I', (c) => c[0][4] === 'I'),
        rule<string[][]>('start', 'Begins on I', (c) => c[0][0] === 'I'),
        rule<string[][]>('full', 'All bars filled', (c) => c[0].every(Boolean), 2),
      ] }) },
  ]),

  ...family('sw-chal', 'songwriting', 'challenge', { instructions: ['A creative constraint is the brief.', 'Constraints force fresh ideas — keep it simple and musical.'], minutes: 5 }, [
    { level: 1, title: 'Three-Chord Song', summary: 'Write a chorus with only three different chords.', build: (r) => prog('Write a four-bar chorus using only THREE different chords (no more, no fewer) and make it start and end on I.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 100, sections: [{ name: 'Chorus', slots: 4, palette: MAJOR_PAL }],
      rules: [
        rule<string[][]>('three', 'Exactly three different chords', (c) => distinct(c[0]) === 3),
        rule<string[][]>('start', 'Starts on I', (c) => c[0][0] === 'I'),
        rule<string[][]>('end', 'Ends on I', (c) => c[0][3] === 'I'),
        rule<string[][]>('full', 'All bars filled', (c) => c[0].every(Boolean), 2),
      ] }) },
    { level: 2, title: 'Three-Note Hook', summary: 'Write a memorable hook with only three pitches.', build: (r) => mel('Write a hook that uses ONLY three different pitches, at least 6 notes, and contains one rest.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 100, chords: ['I', 'IV'], stepsPerBar: 4,
      rules: [
        rule<MelodyInput>('three', 'Exactly three different pitches', (m) => new Set(m.notes.filter((x) => x !== null)).size === 3, 2),
        rule<MelodyInput>('count', 'At least 6 notes', (m) => m.notes.filter((x) => x !== null).length >= 6),
        rule<MelodyInput>('rest', 'Contains a rest', (m) => m.notes.some((x) => x === null) && m.notes.some((x) => x !== null)),
      ] }) },
    { level: 3, title: 'Never Start on I', summary: 'A verse that avoids I until the very last bar.', build: (r) => prog('Write a four-bar verse that never uses I until bar 4, and does not start on vi or V.', {
      key: cmaj(pick(r, KEYS_MAJ)), bpm: 92, sections: [{ name: 'Verse', slots: 4, palette: MAJOR_PAL }],
      rules: [
        rule<string[][]>('noI', 'No I in bars 1–3', (c) => !c[0].slice(0, 3).includes('I')),
        rule<string[][]>('start', 'Does not start on vi or V', (c) => !['vi', 'V'].includes(c[0][0])),
        rule<string[][]>('end', 'Lands on I in bar 4', (c) => c[0][3] === 'I', 2),
        rule<string[][]>('full', 'All bars filled', (c) => c[0].every(Boolean), 2),
      ] }) },
  ]),
];

// ---------------------------------------------------------------- builders
const THEMES = ['A late-night drive home', 'The first day of summer', 'Leaving a small town', 'A letter you never sent', 'City lights after rain', 'Starting over'];

function lyr(r: any, scheme: string, syl: number, lines: number): ComposeSession {
  const theme = pick(r, THEMES);
  const spec: LyricsCompose = {
    tool: 'lyrics', theme, lines, syllables: Array(lines).fill(syl), scheme,
    rules: [
      rule<string[]>('filled', 'All lines written', (c) => c.every((l) => l.trim().split(/\s+/).filter(Boolean).length >= 3), 2),
      rule<string[]>('syl', `Every line is ${syl - 1}–${syl + 1} syllables`, (c) => c.every((l) => Math.abs(countLineSyllables(l) - syl) <= 1)),
      rule<string[]>('rhyme', `Rhyme scheme ${scheme} is followed`, (c) => schemeScore(c, scheme) >= 0.99, 2),
      rule<string[]>('unique', 'No line ends on the same word twice', (c) => new Set(c.map(lastWord).filter(Boolean)).size === c.length),
    ],
  };
  return { type: 'compose', brief: `Write four lines about “${theme}”. Follow the ${scheme} rhyme scheme, about ${syl} syllables per line.`, spec };
}

const BARS: Record<string, number> = { Intro: 4, Verse: 16, 'Pre-Chorus': 8, Chorus: 16, Bridge: 8, Solo: 8, Outro: 4 };
function structure(brief: string, o: { slots: number; bpm: number; budget: number; rules: 'pop' | 'radio' | 'epic' }): ComposeSession {
  const secs = (c: string[]) => c.filter(Boolean);
  const dur = (c: string[]) => (secs(c).reduce((a, s) => a + BARS[s], 0) * 4 * 60) / o.bpm;
  const first = (c: string[], n: string) => secs(c).indexOf(n);
  const rules: Rule<string[]>[] = [
    rule('len', `Song is at most ${Math.floor(o.budget / 60)}:${String(o.budget % 60).padStart(2, '0')}`, (c) => dur(c) <= o.budget),
    rule('min', 'At least 5 sections', (c) => secs(c).length >= 5, 2),
  ];
  if (o.rules === 'pop') rules.push(
    rule('open', 'Begins with Intro or Verse', (c) => ['Intro', 'Verse'].includes(c[0])),
    rule('chor', 'At least two Choruses', (c) => c.filter((x) => x === 'Chorus').length >= 2),
    rule('end', 'Ends with Chorus or Outro', (c) => ['Chorus', 'Outro'].includes(secs(c).slice(-1)[0])),
  );
  if (o.rules === 'radio') rules.push(
    rule('bridge', 'Exactly one Bridge, after a Chorus', (c) => c.filter((x) => x === 'Bridge').length === 1 && c[c.indexOf('Bridge') - 1] === 'Chorus'),
    rule('final', 'A Chorus follows the Bridge', (c) => c.indexOf('Bridge') >= 0 && c.slice(c.indexOf('Bridge') + 1).includes('Chorus')),
    rule('norep', 'No section twice in a row', (c) => secs(c).every((x, i, a) => i === 0 || x !== a[i - 1])),
  );
  if (o.rules === 'epic') rules.push(
    rule('pre', 'Every Chorus is preceded by a Pre-Chorus', (c) => c.every((x, i) => x !== 'Chorus' || c[i - 1] === 'Pre-Chorus')),
    rule('solo', 'Exactly one Solo', (c) => c.filter((x) => x === 'Solo').length === 1),
    rule('bridge', 'Exactly one Bridge', (c) => c.filter((x) => x === 'Bridge').length === 1),
    rule('end', 'Ends with a Chorus', (c) => secs(c).slice(-1)[0] === 'Chorus'),
  );
  const spec: StructureCompose = { tool: 'structure', slots: o.slots, pool: Object.keys(BARS), bpm: o.bpm, barsOf: BARS, rules, budgetSec: o.budget };
  return { type: 'compose', brief, spec };
}
void int; void spellChord; void pcOf; void chordName; void chordFromNumeral; void chordDegrees;
