import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn } from '@/ui/kit';
import { Fretboard } from '@/ui/viz';
import { C, DISC_COLOR } from '@/ui/theme';
import { ToolScreen, ChipRow, NOTE_NAMES } from '@/tools/ui';
import { getEngine } from '@/audio/engine';
import { SCALES, STANDARD_TUNING, mod } from '@/music/theory';
import { scaleNotes, scalePositions } from '@/music/fretboard';
import { seq } from '@/exercises/cues';

const color = DISC_COLOR.guitar;
const KEYS = ['major', 'minor', 'majorPentatonic', 'minorPentatonic', 'blues', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian', 'harmonicMinor', 'melodicMinor'];

export default function Scales() {
  const [root, setRoot] = useState(9);
  const [scale, setScale] = useState('minorPentatonic');
  const [pos, setPos] = useState(-1);
  const [labels, setLabels] = useState<'note' | 'degree'>('note');
  const [heard, setHeard] = useState<string>('');
  const positions = useMemo(() => scalePositions(root, scale), [root, scale]);
  const all = useMemo(() => scaleNotes(root, scale, 15), [root, scale]);
  const shown = pos >= 0 ? positions[Math.min(pos, positions.length - 1)].notes : all;
  const marks = all.map((n) => {
    const inPos = shown.some((s) => s.string === n.string && s.fret === n.fret);
    return { string: n.string, fret: n.fret, label: labels === 'note' ? NOTE_NAMES[n.pc] : String(n.degree + 1), color: n.isRoot ? color : C.text, dim: !inPos };
  }).filter((m) => pos < 0 || !m.dim);
  const playScale = async () => {
    const e = getEngine(); await e.prepare();
    const base = 48 + mod(root - 48, 12);
    const semis = SCALES[scale].formula.map(([, s]) => s);
    e.play(seq([...semis, 12].map((s) => base + s), 0.38, 0.02, 'pluck'), 30);
  };
  const tap = async (s: number, f: number) => {
    const midi = STANDARD_TUNING[s] + f;
    setHeard(`String ${6 - s}, fret ${f} = ${NOTE_NAMES[mod(midi, 12)]}`);
    const e = getEngine(); await e.prepare(); e.play([{ t: 0, dur: 1.2, voice: 'pluck', midi, gain: 0.6 }], 20);
  };
  return (
    <ToolScreen title="SCALE LIBRARY" color={color}>
      <Txt v="display" style={{ marginTop: 6 }} testID="scale-name">{NOTE_NAMES[root]} {SCALES[scale].name}</Txt>
      <Txt v="small" testID="scale-notes">{Array.from(new Set(all.filter((n) => n.fret < 12).sort((a, b) => a.degree - b.degree).map((n) => NOTE_NAMES[n.pc]))).join(' – ')}</Txt>
      <View style={{ marginTop: 14 }}><Fretboard marks={marks} frets={15} color={color} height={190} onPress={tap} /></View>
      <Txt v="small" testID="scale-heard" style={{ marginTop: 6 }}>{heard || 'Tap the fretboard to hear any note.'}</Txt>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
        <Btn testID="scale-play" style={{ flex: 2 }} kind="accent" color={color} label="Play scale" onPress={playScale} />
        <Btn testID="labels" style={{ flex: 1 }} kind="secondary" label={labels === 'note' ? 'Degrees' : 'Notes'} onPress={() => setLabels(labels === 'note' ? 'degree' : 'note')} />
      </View>
      <ChipRow color={color} label="Root" value={root} testPrefix="root" onChange={setRoot} items={NOTE_NAMES.map((n, i) => ({ v: i, label: n }))} />
      <ChipRow color={color} label="Scale" value={scale} testPrefix="scale" onChange={(s) => { setScale(s); setPos(-1); }} items={KEYS.map((k) => ({ v: k, label: SCALES[k].name.replace(' (Ionian)', '').replace(' (Aeolian)', '').replace(' (asc.)', '') }))} />
      <ChipRow color={color} label="Position" value={pos} testPrefix="pos" onChange={setPos} items={[{ v: -1, label: 'All' }, ...positions.map((p, i) => ({ v: i, label: `${i + 1} · fr ${p.lo}–${p.hi}` }))]} />
    </ToolScreen>
  );
}
