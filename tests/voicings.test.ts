import { voicings, LIB_CHORDS, libChord, chordLabel } from '@/music/voicings';
import { STANDARD_TUNING, mod } from '@/music/theory';

describe('chord library voicings', () => {
  test('known open chords are found as the easiest voicing', () => {
    const top = (root: number, key: string) => voicings(root, key, 1)[0].frets.join(',');
    expect(top(0, 'maj')).toBe('x,3,2,0,1,0');
    expect(top(9, 'min')).toBe('x,0,2,2,1,0');
    expect(top(4, 'min')).toBe('0,2,2,0,0,0');
    expect(top(2, 'maj')).toBe('x,x,0,2,3,2');
    expect(top(7, 'dom7')).toBe('3,2,0,0,0,1');
  });

  test('every root × every chord type has at least one voicing', () => {
    const missing: string[] = [];
    for (let r = 0; r < 12; r++) for (const c of LIB_CHORDS) if (!voicings(r, c.key, 1).length) missing.push(chordLabel(r, c.key));
    expect(missing).toEqual([]);
  });

  test('every voicing sounds only chord tones, includes all required tones, root in the bass', () => {
    for (let r = 0; r < 12; r++) for (const c of LIB_CHORDS) for (const v of voicings(r, c.key, 4)) {
      const pcs = new Set(c.semis.map((s) => mod(r + s, 12)));
      v.midi.forEach((m) => expect(pcs.has(mod(m, 12))).toBe(true));
      c.required.forEach((s) => expect(v.midi.some((m) => mod(m, 12) === mod(r + s, 12))).toBe(true));
      expect(mod(v.midi[0], 12)).toBe(r);
      // the midi list matches the fret list
      const fromFrets = v.frets.map((f, s) => (f === 'x' ? null : STANDARD_TUNING[s] + f)).filter((x) => x !== null);
      expect(v.midi).toEqual(fromFrets);
    }
  });

  test('every voicing is physically playable: ≤ 4 fingers, ≤ 4-fret span, no inner mutes', () => {
    for (let r = 0; r < 12; r++) for (const c of LIB_CHORDS) for (const v of voicings(r, c.key, 4)) {
      const fretted = v.frets.filter((f): f is number => typeof f === 'number' && f > 0);
      expect(Math.max(...fretted) - Math.min(...fretted)).toBeLessThanOrEqual(3);
      expect(new Set(v.fingers.filter((f) => f > 0)).size).toBeLessThanOrEqual(4);
      const idx = v.frets.map((f, i) => (f === 'x' ? -1 : i)).filter((i) => i >= 0);
      for (let i = idx[0]; i <= idx[idx.length - 1]; i++) expect(v.frets[i]).not.toBe('x');
    }
  });

  test('F major comes out as a barre chord with finger 1 across the barre', () => {
    const f = voicings(5, 'maj', 4).find((v) => v.barre);
    expect(f).toBeTruthy();
    expect(f!.fingers.filter((x) => x === 1).length).toBeGreaterThanOrEqual(2);
  });

  test('provides several voicings in different positions for common chords', () => {
    expect(voicings(0, 'maj', 4).length).toBeGreaterThanOrEqual(3);
    expect(new Set(voicings(0, 'maj', 4).map((v) => v.baseFret)).size).toBeGreaterThanOrEqual(2);
  });

  test('catalogue includes major/minor, 7ths and extensions', () => {
    ['maj', 'min', 'maj7', 'dom7', 'min7', 'dom9', 'dom13', 'sus2', 'sus4', 'add9', 'dim7', 'm7b5'].forEach((k) => expect(libChord(k)).toBeTruthy());
    expect(chordLabel(3, 'min7')).toBe('E♭m7');
  });
});
