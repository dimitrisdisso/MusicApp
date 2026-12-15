/**
 * Original backing tracks, generated from music theory (never samples): a chord progression in any key,
 * a bass line, a chord-comping pattern and a drum groove per style. Everything is produced one bar at a time
 * so the look-ahead sequencer can loop it and the player can change tempo or mix live.
 */
import type { AudioEvent } from '@/audio/types';
import type { Chunk } from '@/audio/sequencer';
import { CHORD_TYPES, mod } from './theory';
import { ROOT_NAMES } from './voicings';
import { DRUM_PRESETS, drumBar, DrumPattern } from './drums';

interface Step { semis: number; type: string; numeral: string }
const S = (numeral: string, semis: number, type: string): Step => ({ semis, type, numeral });

type BassKind = 'root8' | 'rootFifth' | 'walking' | 'funk' | 'reggae' | 'bossa' | 'half' | 'waltz';
type CompKind = 'strum' | 'pad' | 'offbeat' | 'arp' | 'stabs' | 'charleston' | 'waltz' | 'organ';

export interface Variant { name: string; steps: Step[]; /** harmony repeats every N bars (one chord per bar unless `barsPer`) */ barsPer?: number }
export interface BackingStyle {
  id: string;
  name: string;
  blurb: string;
  beats: 3 | 4;
  bpm: [number, number, number]; // min, default, max
  drums: string; // DrumPattern id
  bass: BassKind;
  comp: CompKind;
  variants: Variant[];
}

export const BACKING_STYLES: BackingStyle[] = [
  { id: 'pop', name: 'Pop', blurb: 'Bright four-chord loop with a steady backbeat.', beats: 4, bpm: [80, 104, 140], drums: 'pop', bass: 'rootFifth', comp: 'strum', variants: [
    { name: 'I – V – vi – IV', steps: [S('I', 0, 'maj'), S('V', 7, 'maj'), S('vi', 9, 'min'), S('IV', 5, 'maj')] },
    { name: 'vi – IV – I – V', steps: [S('vi', 9, 'min'), S('IV', 5, 'maj'), S('I', 0, 'maj'), S('V', 7, 'maj')] },
    { name: 'I – vi – IV – V', steps: [S('I', 0, 'maj'), S('vi', 9, 'min'), S('IV', 5, 'maj'), S('V', 7, 'maj')] },
  ] },
  { id: 'rock', name: 'Rock', blurb: 'Straight eighths and big open chords.', beats: 4, bpm: [90, 118, 160], drums: 'rock8', bass: 'root8', comp: 'strum', variants: [
    { name: 'I – IV – V – IV', steps: [S('I', 0, 'maj'), S('IV', 5, 'maj'), S('V', 7, 'maj'), S('IV', 5, 'maj')] },
    { name: 'I – ♭VII – IV – I', steps: [S('I', 0, 'maj'), S('♭VII', 10, 'maj'), S('IV', 5, 'maj'), S('I', 0, 'maj')] },
    { name: 'i – ♭VI – ♭III – ♭VII (minor)', steps: [S('i', 0, 'min'), S('♭VI', 8, 'maj'), S('♭III', 3, 'maj'), S('♭VII', 10, 'maj')] },
  ] },
  { id: 'blues', name: 'Blues shuffle', blurb: 'Twelve-bar form, shuffle feel, walking bass.', beats: 4, bpm: [70, 96, 140], drums: 'shuffle', bass: 'walking', comp: 'charleston', variants: [
    { name: '12-bar blues', steps: ['I', 'I', 'I', 'I', 'IV', 'IV', 'I', 'I', 'V', 'IV', 'I', 'V'].map((n) => S(n + '7', { I: 0, IV: 5, V: 7 }[n]!, 'dom7')) },
    { name: 'Quick-change blues', steps: ['I', 'IV', 'I', 'I', 'IV', 'IV', 'I', 'I', 'V', 'IV', 'I', 'V'].map((n) => S(n + '7', { I: 0, IV: 5, V: 7 }[n]!, 'dom7')) },
  ] },
  { id: 'jazz', name: 'Jazz swing', blurb: 'ii–V–I harmony, ride cymbal and walking bass.', beats: 4, bpm: [90, 120, 200], drums: 'jazz', bass: 'walking', comp: 'charleston', variants: [
    { name: 'ii – V – I – vi', steps: [S('ii7', 2, 'min7'), S('V7', 7, 'dom7'), S('Imaj7', 0, 'maj7'), S('vi7', 9, 'min7')] },
    { name: 'I – vi – ii – V', steps: [S('Imaj7', 0, 'maj7'), S('vi7', 9, 'min7'), S('ii7', 2, 'min7'), S('V7', 7, 'dom7')] },
    { name: 'Minor ii – V – i', steps: [S('iiø7', 2, 'm7b5'), S('V7', 7, 'dom7'), S('i7', 0, 'min7'), S('i7', 0, 'min7')] },
  ] },
  { id: 'funk', name: 'Funk', blurb: 'Tight sixteenth-note groove on two chords.', beats: 4, bpm: [84, 98, 120], drums: 'funk', bass: 'funk', comp: 'stabs', variants: [
    { name: 'i7 – IV7 (Dorian vamp)', steps: [S('i7', 0, 'min7'), S('i7', 0, 'min7'), S('IV7', 5, 'dom7'), S('i7', 0, 'min7')] },
    { name: 'I7 – IV7', steps: [S('I7', 0, 'dom7'), S('I7', 0, 'dom7'), S('IV7', 5, 'dom7'), S('IV7', 5, 'dom7')] },
  ] },
  { id: 'reggae', name: 'Reggae', blurb: 'One-drop groove with offbeat chops.', beats: 4, bpm: [66, 78, 100], drums: 'reggae', bass: 'reggae', comp: 'offbeat', variants: [
    { name: 'I – IV', steps: [S('I', 0, 'maj'), S('I', 0, 'maj'), S('IV', 5, 'maj'), S('IV', 5, 'maj')] },
    { name: 'I – vi – IV – V', steps: [S('I', 0, 'maj'), S('vi', 9, 'min'), S('IV', 5, 'maj'), S('V', 7, 'maj')] },
  ] },
  { id: 'bossa', name: 'Bossa nova', blurb: 'Gentle Brazilian groove with seventh chords.', beats: 4, bpm: [90, 116, 150], drums: 'bossa', bass: 'bossa', comp: 'stabs', variants: [
    { name: 'Imaj7 – ii7 – V7 – Imaj7', steps: [S('Imaj7', 0, 'maj7'), S('ii7', 2, 'min7'), S('V7', 7, 'dom7'), S('Imaj7', 0, 'maj7')] },
    { name: 'i7 – iiø7 – V7 – i7', steps: [S('i7', 0, 'min7'), S('iiø7', 2, 'm7b5'), S('V7', 7, 'dom7'), S('i7', 0, 'min7')] },
  ] },
  { id: 'ballad', name: 'Ballad', blurb: 'Slow, spacious, arpeggiated.', beats: 4, bpm: [56, 70, 92], drums: 'ballad', bass: 'half', comp: 'arp', variants: [
    { name: 'I – iii – IV – V', steps: [S('I', 0, 'maj'), S('iii', 4, 'min'), S('IV', 5, 'maj'), S('V', 7, 'maj')] },
    { name: 'vi – IV – I – V', steps: [S('vi', 9, 'min'), S('IV', 5, 'maj'), S('I', 0, 'maj'), S('V', 7, 'maj')] },
  ] },
  { id: 'folk', name: 'Folk waltz', blurb: 'Three-four oom-pah-pah.', beats: 3, bpm: [80, 100, 130], drums: 'waltz', bass: 'waltz', comp: 'waltz', variants: [
    { name: 'I – IV – I – V', steps: [S('I', 0, 'maj'), S('IV', 5, 'maj'), S('I', 0, 'maj'), S('V', 7, 'maj')] },
    { name: 'i – iv – i – V (minor)', steps: [S('i', 0, 'min'), S('iv', 5, 'min'), S('i', 0, 'min'), S('V', 7, 'maj')] },
  ] },
  { id: 'organ', name: 'Soul groove', blurb: 'Warm organ pad over a half-time beat.', beats: 4, bpm: [60, 76, 100], drums: 'half', bass: 'half', comp: 'organ', variants: [
    { name: 'I – IV – I – V', steps: [S('I', 0, 'maj'), S('IV', 5, 'maj'), S('I', 0, 'maj'), S('V', 7, 'maj')] },
    { name: 'i7 – iv7 – i7 – V7', steps: [S('i7', 0, 'min7'), S('iv7', 5, 'min7'), S('i7', 0, 'min7'), S('V7', 7, 'dom7')] },
  ] },
];
export const styleById = (id: string) => BACKING_STYLES.find((s) => s.id === id)!;

export interface BackingChord { label: string; numeral: string; rootPc: number; type: string; pcs: number[]; midi: number[] }
export interface BackingOptions { style: string; variant?: number; keyPc: number; bpm?: number; mix?: { drums: number; bass: number; chords: number }; }
export interface Backing {
  style: BackingStyle;
  chords: BackingChord[];
  bpm: number;
  barSec: number;
  setBpm(b: number): void;
  setMix(m: { drums: number; bass: number; chords: number }): void;
  /** One bar of audio; `index` may exceed the progression length (it loops). */
  bar(index: number): Chunk;
}

const typeSemis = (type: string) => CHORD_TYPES[type].formula.map(([, s]) => s);

function chordOf(step: Step, keyPc: number): BackingChord {
  const rootPc = mod(keyPc + step.semis, 12);
  const sem = typeSemis(step.type);
  const pcs = sem.map((s) => mod(rootPc + s, 12));
  // close voicing around G3–C5: root in [52,64), then stacked
  const root = 52 + mod(rootPc - 52, 12);
  const midi = sem.map((s) => root + s).map((m) => (m > 69 ? m - 12 : m));
  return { label: ROOT_NAMES(rootPc) + (CHORD_TYPES[step.type]?.symbol ?? ''), numeral: step.numeral, rootPc, type: step.type, pcs, midi: midi.sort((a, b) => a - b) };
}

const bassRoot = (pc: number) => 36 + mod(pc - 36, 12);
const fifthOf = (c: BackingChord) => bassRoot(c.rootPc) + 7;
const thirdOf = (c: BackingChord) => bassRoot(c.rootPc) + (typeSemis(c.type).includes(3) ? 3 : 4);

function bassBar(kind: BassKind, c: BackingChord, next: BackingChord, beats: number, spb: number): AudioEvent[] {
  const r = bassRoot(c.rootPc), f = fifthOf(c);
  const ev = (beat: number, midi: number, durBeats: number, gain = 0.8): AudioEvent => ({ t: beat * spb, dur: durBeats * spb * 0.92, voice: 'bass', midi, gain });
  switch (kind) {
    case 'root8': return Array.from({ length: beats * 2 }, (_, i) => ev(i / 2, r, 0.5, i % 2 ? 0.6 : 0.8));
    case 'rootFifth': return [ev(0, r, 1.5), ev(1.5, r, 0.5, 0.6), ev(2, f, 1), ev(3, r + 12 > 47 ? r : r + 12, 1, 0.65)].slice(0, beats === 3 ? 3 : 4);
    case 'half': return [ev(0, r, 2.8), ev(3, r, 0.9, 0.6)].slice(0, 2);
    case 'walking': {
      // beat 1 root, beats 2–3 chord tones, beat 4 chromatic/diatonic approach to the next root
      const nr = bassRoot(next.rootPc);
      const approach = nr + (nr > r ? -1 : 1) * (Math.abs(nr - r) % 12 === 0 ? 0 : 1);
      const app = approach === r ? nr - 1 : approach;
      return [ev(0, r, 1), ev(1, thirdOf(c), 1, 0.7), ev(2, f, 1, 0.7), ev(3, app, 1, 0.7)].slice(0, beats);
    }
    case 'funk': return [ev(0, r, 0.4), ev(0.75, r, 0.2, 0.6), ev(1.5, r + 12 > 47 ? r : r + 12, 0.25, 0.7), ev(2, r, 0.4), ev(2.75, f, 0.25, 0.65), ev(3.5, r, 0.4, 0.7)];
    case 'reggae': return [ev(0, r, 0.75, 0.5), ev(1.5, f, 0.5, 0.8), ev(2, r, 1.0, 0.8), ev(3.5, r, 0.4, 0.7)];
    case 'bossa': return [ev(0, r, 1.4), ev(1.5, f, 1), ev(2, r, 1.4), ev(3.5, f, 0.5)];
    case 'waltz': return [ev(0, r, 1.4), ev(1.5, f, 0.4, 0.5), ev(2, r, 0.9, 0.5)].slice(0, beats === 3 ? 3 : 1);
  }
}

function compBar(kind: CompKind, c: BackingChord, beats: number, spb: number): AudioEvent[] {
  const tones = c.midi;
  const len = beats * spb;
  const hit = (t: number, dur: number, voice: AudioEvent['voice'], gain: number, notes = tones, strumMs = 0.012): AudioEvent[] =>
    notes.map((m, i) => ({ t: t * spb + i * strumMs, dur: dur * spb, voice, midi: m, gain }));
  switch (kind) {
    case 'strum': return [...hit(0, 1.8, 'pluck', 0.5), ...hit(1.5, 0.5, 'pluck', 0.35), ...hit(2, 1.5, 'pluck', 0.42), ...hit(3, 0.9, 'pluck', 0.4, tones, 0.018)].filter((e) => e.t < len);
    case 'pad': return hit(0, beats, 'pad', 0.5, tones, 0);
    case 'organ': return hit(0, beats - 0.05, 'organ', 0.5, tones, 0);
    case 'offbeat': return Array.from({ length: beats }, (_, b) => hit(b + 0.5, 0.25, 'organ', 0.55, tones.slice(0, 4), 0)).flat();
    case 'arp': {
      const order = [0, 1, 2, tones.length > 3 ? 3 : 1, 2, 1, 0, 1];
      return Array.from({ length: beats * 2 }, (_, i) => ({ t: (i / 2) * spb, dur: spb * 1.2, voice: 'pluck' as const, midi: tones[order[i % order.length] % tones.length] - (i === 0 ? 12 : 0), gain: 0.42 }));
    }
    case 'stabs': return [0.5, 1.75, 2.5, 3.5].filter((p) => p < beats).flatMap((p) => hit(p, 0.18, 'pluck', 0.5, tones, 0.006));
    case 'charleston': return [...hit(0, 1.5, 'pluck', 0.42, tones, 0.01), ...hit(2.5, 0.8, 'pluck', 0.35, tones, 0.01)].filter((e) => e.t < len);
    case 'waltz': return [...hit(1, 0.9, 'pluck', 0.4, tones, 0.008), ...hit(2, 0.9, 'pluck', 0.4, tones, 0.008)].filter((e) => e.t < len);
  }
}

export function buildBacking(o: BackingOptions): Backing {
  const style = styleById(o.style);
  const variant = style.variants[Math.min(o.variant ?? 0, style.variants.length - 1)];
  const chords = variant.steps.map((s) => chordOf(s, o.keyPc));
  const drumPat: DrumPattern = DRUM_PRESETS.find((p) => p.id === style.drums)!;
  const b: Backing = {
    style, chords,
    bpm: o.bpm ?? style.bpm[1],
    get barSec() { return (60 / this.bpm) * style.beats; },
    setBpm(x: number) { b.bpm = Math.max(style.bpm[0] * 0.6, Math.min(style.bpm[2] * 1.4, x)); },
    setMix(m) { mix = m; },
    bar(index: number): Chunk {
      const i = index % chords.length;
      const c = chords[i], next = chords[(i + 1) % chords.length];
      const spb = 60 / b.bpm;
      const events: AudioEvent[] = [];
      if (mix.chords > 0) events.push(...compBar(style.comp, c, style.beats, spb).map((e) => ({ ...e, gain: (e.gain ?? 0.5) * mix.chords })));
      if (mix.bass > 0) events.push(...bassBar(style.bass, c, next, style.beats, spb).filter((e) => (e.gain ?? 1) > 0 && e.dur > 0).map((e) => ({ ...e, gain: (e.gain ?? 0.8) * mix.bass })));
      if (mix.drums > 0) events.push(...drumBar(drumPat, b.bpm, { volume: 0.8 * mix.drums }).events);
      const marks: { t: number; data: any }[] = [{ t: 0, data: { bar: i, chord: c.label, beat: 0 } }];
      for (let k = 1; k < style.beats; k++) marks.push({ t: k * spb, data: { bar: i, beat: k } });
      return { events, length: spb * style.beats, marks };
    },
  };
  let mix = o.mix ?? { drums: 1, bass: 1, chords: 1 };
  return b;
}
