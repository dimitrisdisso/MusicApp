import { N, noteName, spellScale, spellChord, majorKeySignature, majorTonicForSignature, diatonicChords, chordFromNumeral, chordName, identifyChord, CIRCLE_MAJOR, relativeMinor, midiToFreq, chordMidi, transpose, signatureLabel, scaleMidi } from '../src/music/theory';

const names = (ns: ReturnType<typeof spellScale>) => ns.map(noteName).join(' ');

describe('spelling', () => {
  test('F# major has E#', () => expect(names(spellScale(N('F#'), 'major'))).toBe('F♯ G♯ A♯ B C♯ D♯ E♯'));
  test('Db major uses flats', () => expect(names(spellScale(N('Db'), 'major'))).toBe('D♭ E♭ F G♭ A♭ B♭ C'));
  test('D dorian', () => expect(names(spellScale(N('D'), 'dorian'))).toBe('D E F G A B C'));
  test('A harmonic minor', () => expect(names(spellScale(N('A'), 'harmonicMinor'))).toBe('A B C D E F G♯'));
  test('minor pentatonic', () => expect(names(spellScale(N('E'), 'minorPentatonic'))).toBe('E G A B D'));
  test('chords', () => {
    expect(spellChord({ root: N('Bb'), type: 'maj7' }).map(noteName)).toEqual(['B♭', 'D', 'F', 'A']);
    expect(spellChord({ root: N('F#'), type: 'dim' }).map(noteName)).toEqual(['F♯', 'A', 'C']);
    expect(spellChord({ root: N('G'), type: 'dom7' }).map(noteName)).toEqual(['G', 'B', 'D', 'F']);
  });
});

describe('keys', () => {
  test('signatures', () => {
    expect(majorKeySignature(N('C'))).toBe(0);
    expect(majorKeySignature(N('G'))).toBe(1);
    expect(majorKeySignature(N('F'))).toBe(-1);
    expect(majorKeySignature(N('Gb'))).toBe(-6);
    expect(majorKeySignature(N('F#'))).toBe(6);
    expect(signatureLabel(-3)).toBe('3 ♭');
  });
  test('round trip sig -> tonic', () => {
    for (let s = -7; s <= 7; s++) expect(majorKeySignature(majorTonicForSignature(s))).toBe(s);
  });
  test('circle order & relative minor', () => {
    expect(CIRCLE_MAJOR.slice(0, 4).map(noteName)).toEqual(['C', 'G', 'D', 'A']);
    expect(noteName(CIRCLE_MAJOR[11])).toBe('F');
    expect(noteName(relativeMinor(N('Eb')))).toBe('C');
  });
});

describe('harmony', () => {
  test('C major diatonic triads', () => {
    const c = diatonicChords({ tonic: N('C'), mode: 'major' });
    expect(c.map((x) => chordName(x))).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°']);
    expect(c.map((x) => x.numeral)).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
  });
  test('diatonic sevenths', () => {
    const c = diatonicChords({ tonic: N('C'), mode: 'major' }, 4);
    expect(c.map((x) => x.type)).toEqual(['maj7', 'min7', 'min7', 'maj7', 'dom7', 'min7', 'm7b5']);
  });
  test('A minor numerals', () => {
    const c = diatonicChords({ tonic: N('A'), mode: 'minor' });
    expect(c.map((x) => x.numeral)).toEqual(['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII']);
  });
  test('numerals to chords', () => {
    const k = { tonic: N('G'), mode: 'major' as const };
    expect(chordName(chordFromNumeral(k, 'V7'))).toBe('D7');
    expect(chordName(chordFromNumeral(k, 'bVII'))).toBe('F');
    expect(chordName(chordFromNumeral(k, 'vi'))).toBe('Em');
    expect(chordName(chordFromNumeral(k, 'IVmaj7'))).toBe('Cmaj7');
  });
  test('identify', () => {
    expect(identifyChord([0, 3, 6, 10])).toBe('m7b5');
    expect(identifyChord([0, 1])).toBeNull();
  });
});

describe('pitch math', () => {
  test('A4', () => expect(midiToFreq(69)).toBeCloseTo(440));
  test('voicing', () => expect(chordMidi({ root: N('G'), type: 'maj' }, 48)).toEqual([55, 59, 62]));
  test('transpose', () => expect(noteName(transpose(N('E'), 3, 4))).toBe('G♯'));
  test('scale midi', () => expect(scaleMidi(N('C'), 'major', 4)).toEqual([60, 62, 64, 65, 67, 69, 71, 72]));
});
