import { BACKING_STYLES, buildBacking } from '@/music/backing';
import { mod } from '@/music/theory';

describe('backing tracks', () => {
  test('every style × variant × key builds bars whose pitches belong to the chord and fit the bar', () => {
    for (const st of BACKING_STYLES) st.variants.forEach((_v, vi) => {
      for (const key of [0, 1, 4, 6, 9, 10]) {
        const b = buildBacking({ style: st.id, variant: vi, keyPc: key });
        for (let i = 0; i < b.chords.length * 2; i++) {
          const bar = b.bar(i);
          const c = b.chords[i % b.chords.length];
          expect(bar.length).toBeCloseTo(b.barSec, 9);
          expect(bar.events.length).toBeGreaterThan(4);
          for (const e of bar.events) {
            expect(e.t).toBeGreaterThanOrEqual(0);
            expect(e.t).toBeLessThan(bar.length + 0.1);
            if (e.voice === 'pluck' || e.voice === 'pad' || e.voice === 'organ') expect(c.pcs).toContain(mod(e.midi!, 12));
          }
          // bass: the first note of each bar is the chord root
          const bass = bar.events.filter((e) => e.voice === 'bass').sort((a, b) => a.t - b.t);
          if (bass.length) expect(mod(bass[0].midi!, 12)).toBe(c.rootPc);
          bass.forEach((e) => { expect(e.midi!).toBeGreaterThanOrEqual(33); expect(e.midi!).toBeLessThanOrEqual(56); });
        }
      }
    });
  });

  test('transposing the key transposes every chord by the same interval', () => {
    for (const st of BACKING_STYLES) {
      const a = buildBacking({ style: st.id, keyPc: 0 });
      const b = buildBacking({ style: st.id, keyPc: 5 });
      a.chords.forEach((c, i) => { expect(b.chords[i].rootPc).toBe(mod(c.rootPc + 5, 12)); expect(b.chords[i].type).toBe(c.type); });
    }
  });

  test('chord symbols are right: pop in G = G D Em C; 12-bar blues in A starts A7 … D7 … E7', () => {
    expect(buildBacking({ style: 'pop', keyPc: 7 }).chords.map((c) => c.label)).toEqual(['G', 'D', 'Em', 'C']);
    const blues = buildBacking({ style: 'blues', keyPc: 9 }).chords.map((c) => c.label);
    expect(blues).toHaveLength(12);
    expect(blues[0]).toBe('A7'); expect(blues[4]).toBe('D7'); expect(blues[8]).toBe('E7'); expect(blues[11]).toBe('E7');
  });

  test('tempo changes the bar length exactly; mix controls remove instruments', () => {
    const b = buildBacking({ style: 'rock', keyPc: 0, bpm: 120 });
    expect(b.barSec).toBeCloseTo(2);
    b.setBpm(60);
    expect(b.barSec).toBeCloseTo(4);
    b.setMix({ drums: 0, bass: 1, chords: 1 });
    expect(b.bar(0).events.some((e) => ['kick', 'snare', 'hat'].includes(e.voice))).toBe(false);
    b.setMix({ drums: 1, bass: 0, chords: 0 });
    expect(b.bar(0).events.every((e) => ['kick', 'snare', 'hat', 'openhat', 'clap', 'rim', 'ride', 'tom'].includes(e.voice))).toBe(true);
  });

  test('walking bass approaches the next root by a half step on beat 4', () => {
    const b = buildBacking({ style: 'jazz', keyPc: 0 });
    const bar0 = b.bar(0).events.filter((e) => e.voice === 'bass').sort((x, y) => x.t - y.t);
    const next = b.chords[1].rootPc;
    expect(Math.abs(mod(bar0[3].midi! - next + 6, 12) - 6)).toBeLessThanOrEqual(1);
  });

  test('folk waltz is in 3', () => {
    const b = buildBacking({ style: 'folk', keyPc: 0, bpm: 90 });
    expect(b.barSec).toBeCloseTo((60 / 90) * 3);
  });
});
