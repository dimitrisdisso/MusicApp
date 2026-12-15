import React, { useState } from 'react';
import { View } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn } from '@/ui/kit';
import { Piano } from '@/ui/viz';
import { C, DISC_COLOR } from '@/ui/theme';
import { ToolScreen, ChipRow, NOTE_NAMES } from '@/tools/ui';
import { getEngine } from '@/audio/engine';
import { LIB_CHORDS, libChord } from '@/music/voicings';
import { midiName, mod } from '@/music/theory';

const color = DISC_COLOR.theory;

export default function PianoTool() {
  const [oct, setOct] = useState(3);
  const [chordMode, setChordMode] = useState(false);
  const [type, setType] = useState('maj');
  const [last, setLast] = useState<number[]>([]);
  const from = 12 * (oct + 1), to = from + 24;
  const press = async (m: number) => {
    const e = getEngine(); await e.prepare();
    const notes = chordMode ? libChord(type).semis.filter((s) => s < 13 || type.includes('9')).map((s) => m + s).slice(0, 5) : [m];
    setLast(notes);
    e.play(notes.map((n, i) => ({ t: i * (chordMode ? 0.012 : 0), dur: 1.4, voice: 'piano' as const, midi: n, gain: chordMode ? 0.5 : 0.7 })), 10);
  };
  return (
    <ToolScreen title="VIRTUAL PIANO" color={color}>
      <Txt v="display" style={{ marginTop: 6 }}>Piano</Txt>
      <Txt v="num" testID="piano-last" color={color} style={{ marginTop: 4 }}>{last.length ? last.map((m) => midiName(m)).join('  ') : 'Tap a key'}</Txt>
      <View style={{ marginTop: 14 }}><Piano from={from} to={to} height={190} color={color} selected={last} onPress={press} labelAll={false} /></View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        <Btn testID="oct-down" style={{ flex: 1 }} kind="secondary" label="Octave −" onPress={() => setOct(Math.max(0, oct - 1))} />
        <Txt v="h2" style={{ alignSelf: 'center' }} testID="octave">C{oct}–C{oct + 2}</Txt>
        <Btn testID="oct-up" style={{ flex: 1 }} kind="secondary" label="Octave +" onPress={() => setOct(Math.min(6, oct + 1))} />
      </View>
      <ChipRow color={color} label="Mode" value={chordMode ? 'chord' : 'note'} testPrefix="pmode" onChange={(v) => setChordMode(v === 'chord')} items={[{ v: 'note', label: 'Single notes' }, { v: 'chord', label: 'Chords from key' }]} />
      {chordMode && <ChipRow color={color} label="Chord type" value={type} testPrefix="ptype" onChange={setType} items={LIB_CHORDS.slice(0, 16).map((c) => ({ v: c.key, label: c.symbol || 'maj' }))} />}
      <Txt v="small" style={{ marginTop: 12 }}>{chordMode ? `Tap any key to play a ${libChord(type).name} chord rooted there (${NOTE_NAMES[mod(last[0] ?? 0, 12)]}).` : 'Two octaves are shown; shift the range with the octave buttons.'}</Txt>
      <View style={{ height: 1, backgroundColor: C.line, marginTop: 14 }} />
    </ToolScreen>
  );
}
