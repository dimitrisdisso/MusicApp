import React, { useMemo, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn } from '@/ui/kit';
import { ChordBox } from '@/ui/viz';
import { C, DISC_COLOR } from '@/ui/theme';
import { ToolScreen, ChipRow, NOTE_NAMES } from '@/tools/ui';
import { getEngine } from '@/audio/engine';
import { LIB_CHORDS, libChord, voicings, chordLabel } from '@/music/voicings';
import { strum } from '@/exercises/cues';
import { midiName } from '@/music/theory';

const color = DISC_COLOR.guitar;
const CATS = ['Triads', 'Suspended', 'Sevenths', 'Extended', 'Altered'] as const;

export default function Chords() {
  const [root, setRoot] = useState(0);
  const [cat, setCat] = useState<(typeof CATS)[number]>('Triads');
  const [type, setType] = useState('maj');
  const [vi, setVi] = useState(0);
  const list = useMemo(() => voicings(root, type, 4), [root, type]);
  const v = list[Math.min(vi, list.length - 1)];
  const play = async () => { if (!v) return; const e = getEngine(); await e.prepare(); e.play(strum(v.midi, 2.4, 0), 30); };
  const types = LIB_CHORDS.filter((c) => c.category === cat);
  const info = libChord(type);
  return (
    <ToolScreen title="CHORD LIBRARY" color={color}>
      <Txt v="display" style={{ marginTop: 6 }} testID="chord-name">{chordLabel(root, type)}</Txt>
      <Txt v="small">{info.name} · {info.semis.map((s) => NOTE_NAMES[(root + s) % 12]).filter((n, i, a) => a.indexOf(n) === i).join(' – ')}</Txt>
      <View style={{ alignItems: 'center', marginTop: 14 }}>
        {v ? <ChordBox frets={v.frets} fingers={v.fingers} baseFret={v.baseFret} color={color} /> : <Txt v="body">No playable voicing.</Txt>}
        {v && <Txt v="small" testID="chord-frets">{v.frets.join(' ')}  ·  fingers {v.fingers.map((f) => f || '–').join(' ')}{v.barre ? '  ·  barre' : ''}</Txt>}
        {v && <Txt v="small">{v.midi.map((m) => midiName(m)).join('  ')}</Txt>}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
        <Btn testID="chord-play" style={{ flex: 2 }} kind="accent" color={color} label="Strum" onPress={play} />
        {list.map((_, i) => <Pressable key={i} testID={`voicing-${i}`} accessibilityRole="button" accessibilityLabel={`Voicing ${i + 1}`} onPress={() => setVi(i)} style={{ width: 44, height: 50, borderRadius: 10, borderWidth: 1, borderColor: i === vi ? color : C.line, alignItems: 'center', justifyContent: 'center' }}><Txt v="h2" color={i === vi ? color : C.textDim}>{i + 1}</Txt></Pressable>)}
      </View>
      <ChipRow color={color} label="Root" value={root} testPrefix="root" onChange={(r) => { setRoot(r); setVi(0); }} items={NOTE_NAMES.map((n, i) => ({ v: i, label: n }))} />
      <ChipRow color={color} label="Family" value={cat} testPrefix="cat" onChange={(c) => { setCat(c); const t = LIB_CHORDS.find((x) => x.category === c)!; setType(t.key); setVi(0); }} items={CATS.map((c) => ({ v: c, label: c }))} />
      <ChipRow color={color} label="Chord" value={type} testPrefix="type" onChange={(t) => { setType(t); setVi(0); }} items={types.map((t) => ({ v: t.key, label: t.symbol || 'maj' }))} />
    </ToolScreen>
  );
}
