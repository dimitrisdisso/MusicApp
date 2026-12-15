import { SCORES, parse, scaleScore } from '@/music/scores';
import { layoutScore, spell, spelledName, assignTab, noteShape, keyAccidentals, scoreSeconds, noteTimes, scoreScale } from '@/music/notation';
import { SCALES, STANDARD_TUNING, spellScale, N } from '@/music/theory';

describe('notation', () => {
  test('every built-in score has full bars and a playable tab that sounds the written pitch', () => {
    for (const s of SCORES) {
      let beats = 0; s.notes.forEach((n) => (beats += n.beats));
      expect(beats % s.beatsPerBar).toBeCloseTo(0, 6);
      s.notes.forEach((n) => {
        if (n.midi === null) return;
        expect(n.string).toBeDefined();
        expect(STANDARD_TUNING[n.string!] + n.fret!).toBe(n.midi);
        expect(n.fret!).toBeLessThanOrEqual(17);
      });
    }
  });

  test('spelling follows the key: F♯ major has E♯ not F; Bb major has B♭; chromatic notes use the key’s direction', () => {
    const fs = spellScale(N('F#'), 'major');
    expect(spelledName(spell(65, 6, fs)).startsWith('E♯')).toBe(true);
    const bb = spellScale(N('Bb'), 'major');
    expect(spelledName(spell(70, -2, bb)).startsWith('B♭')).toBe(true);
    expect(spelledName(spell(61, 0)).startsWith('C♯')).toBe(true);
    expect(spelledName(spell(61, -3)).startsWith('D♭')).toBe(true);
    expect(spelledName(spell(60, 0))).toBe('C4');
    expect(keyAccidentals(2)).toEqual({ 3: 1, 0: 1 }); // D major: F♯ C♯ (letter idx F=3, C=0)
  });

  test('staff positions are right: E4 on the bottom line, C4 needs one ledger line, A5 needs two, middle line B4', () => {
    const mk = (midi: number) => layoutScore({ ...SCORES[1], guitar: false, notes: [{ midi, beats: 1 }, { midi: null, beats: 3 }] }, 400).notes[0];
    expect(mk(64).pos).toBe(0);
    expect(mk(71).pos).toBe(4);
    expect(mk(60).pos).toBe(-2); expect(mk(60).ledgers).toEqual([-2]);
    expect(mk(81).pos).toBe(10); expect(mk(81).ledgers).toEqual([10]);
    expect(mk(84).ledgers).toEqual([10, 12]);
    expect(mk(62).ledgers).toEqual([]);
  });

  test('accidentals print once per bar and are cancelled by naturals', () => {
    const s = { ...SCORES[1], guitar: false, tonicPc: 0, minor: false, keySig: 0, notes: parse('F4:1 F#4:1 F#4:1 F4:1') };
    const l = layoutScore(s as any, 400).notes;
    expect(l.map((n) => n.acc)).toEqual([null, 1, null, 0]);
    const d = { ...s, keySig: 2, notes: parse('F#4:1 F4:1 F#4:1 C#4:1') };
    const ld = layoutScore(d as any, 400).notes;
    expect(ld.map((n) => n.acc)).toEqual([null, 0, 1, null]);
  });

  test('note shapes: whole/half/quarter/eighth/sixteenth, dotted', () => {
    expect(noteShape(4)).toMatchObject({ filled: false, hasStem: false });
    expect(noteShape(2)).toMatchObject({ filled: false, hasStem: true, flags: 0 });
    expect(noteShape(1)).toMatchObject({ filled: true, flags: 0 });
    expect(noteShape(0.5)).toMatchObject({ filled: true, flags: 1 });
    expect(noteShape(0.25)).toMatchObject({ flags: 2 });
    expect(noteShape(1.5).dots).toBe(1);
    expect(noteShape(3)).toMatchObject({ dots: 1, filled: false });
  });

  test('layout: measures hold exactly one bar, notes are strictly left-to-right, everything fits the width', () => {
    for (const s of SCORES) for (const width of [320, 390, 520]) {
      const L = layoutScore(s, width);
      for (const sys of L.systems) {
        const last = sys.measures[sys.measures.length - 1];
        expect(last.x + last.width).toBeLessThanOrEqual(width + 1);
        sys.measures.forEach((m) => {
          expect(m.notes.reduce((a, i) => a + L.notes[i].beats, 0)).toBeCloseTo(s.beatsPerBar, 6);
          m.notes.forEach((i) => { expect(L.notes[i].x).toBeGreaterThan(m.x); expect(L.notes[i].x).toBeLessThan(m.x + m.width); });
        });
      }
      for (let i = 1; i < L.notes.length; i++) {
        const same = L.systems.find((sy) => sy.measures.some((m) => m.notes.includes(i)))!.index === L.systems.find((sy) => sy.measures.some((m) => m.notes.includes(i - 1)))!.index;
        if (same) expect(L.notes[i].x).toBeGreaterThan(L.notes[i - 1].x);
      }
    }
  });

  test('narrow screens wrap into more systems', () => {
    expect(layoutScore(SCORES[0], 300).systems.length).toBeGreaterThan(layoutScore(SCORES[0], 700).systems.length);
  });

  test('beams join eighth/sixteenth notes within a beat only', () => {
    const L = layoutScore(SCORES.find((s) => s.id === 'emin-run')!, 420);
    expect(L.beamGroups.length).toBeGreaterThan(4);
    L.beamGroups.forEach((g) => {
      const beats = new Set(g.notes.map((i) => Math.floor(L.notes[i].beatStart + 1e-9)));
      expect(beats.size).toBe(1);
      expect(new Set(g.notes.map((i) => L.notes[i].stemUp)).size).toBe(1);
    });
  });

  test('tab assignment finds the lowest-motion fingering', () => {
    const t = assignTab([64, 62, 60, 59]); // E4 D4 C4 B3
    // these all sit comfortably on one or two strings near the nut
    expect(Math.max(...t.map((x) => x!.fret))).toBeLessThanOrEqual(5);
    const pitched = t.map((x, i) => STANDARD_TUNING[x!.string] + x!.fret);
    expect(pitched).toEqual([64, 62, 60, 59]);
    expect(assignTab([null, 40])[0]).toBeNull();
  });

  test('generated scale scores: right key signature, notes belong to the scale, tab sounds the pitch', () => {
    const g = scaleScore(7, 'major');
    expect(g.keySig).toBe(1);
    const sc = scaleScore(2, 'dorian'); // D dorian → parent C major
    expect(sc.keySig).toBe(0);
    const mp = scaleScore(9, 'minorPentatonic');
    expect(mp.keySig).toBe(0);
    for (const key of Object.keys(SCALES)) {
      const s = scaleScore(4, key);
      const pcs = SCALES[key].formula.map(([, x]) => (4 + x) % 12);
      s.notes.filter((n) => n.midi !== null).forEach((n) => { expect(pcs).toContain(n.midi! % 12); expect(STANDARD_TUNING[n.string!] + n.fret!).toBe(n.midi); });
      expect(layoutScore(s, 390).notes.length).toBe(s.notes.length);
    }
  });

  test('timing: note start times follow tempo; scale key spelled', () => {
    const s = SCORES[0];
    const t = noteTimes(s);
    expect(t[1] - t[0]).toBeCloseTo((0.5 * 60) / s.bpm);
    expect(scoreSeconds(s)).toBeCloseTo((16 * 60) / s.bpm);
    expect(scoreScale(SCORES.find((x) => x.id === 'first-light')!)!.length).toBe(7);
  });
});
