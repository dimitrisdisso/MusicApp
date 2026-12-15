import React from 'react';
import { ScrollView, View, Pressable } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '@/ui/Txt';
import { Hair, tick } from '@/ui/kit';
import { C, DISC_COLOR } from '@/ui/theme';

const TOOLS: { id: string; name: string; desc: string; color: string; mic?: boolean }[] = [
  { id: 'tuner', name: 'Guitar tuner', desc: 'Per-string detection, live cents', color: DISC_COLOR.guitar, mic: true },
  { id: 'metronome', name: 'Metronome', desc: 'Meters, subdivisions, accents, tap tempo', color: DISC_COLOR.rhythm },
  { id: 'drums', name: 'Drum machine', desc: 'Step grid, swing, presets', color: DISC_COLOR.rhythm },
  { id: 'backing', name: 'Backing tracks', desc: '10 styles, any key and tempo', color: DISC_COLOR.guitar },
  { id: 'chords', name: 'Chord library', desc: 'Diagrams, fingerings, audio', color: DISC_COLOR.guitar },
  { id: 'scales', name: 'Scale library', desc: 'Interactive fretboard, positions', color: DISC_COLOR.guitar },
  { id: 'piano', name: 'Virtual piano', desc: 'Multi-octave, chords', color: DISC_COLOR.theory },
  { id: 'warmup', name: 'Vocal warm-up', desc: 'Range-aware, progressive', color: DISC_COLOR.vocals, mic: true },
  { id: 'range', name: 'Vocal range', desc: 'Lowest, highest, comfortable', color: DISC_COLOR.vocals, mic: true },
  { id: 'studio', name: 'Recording studio', desc: 'Record, play back, compare takes', color: DISC_COLOR.vocals, mic: true },
  { id: 'notation', name: 'Sheet music & tab', desc: 'Interactive score with playback', color: DISC_COLOR.guitar },
];

export default function Tools() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: 40 }}>
      <Txt v="label">TOOLS</Txt>
      <Txt v="display" style={{ marginTop: 6 }}>Studio</Txt>
      <Hair style={{ marginVertical: 14 }} />
      {TOOLS.map((t) => (
        <Pressable key={t.id} testID={`tool-${t.id}`} onPress={() => { tick(); router.push(`/tools/${t.id}` as any); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <View style={{ width: 4, height: 34, backgroundColor: t.color }} />
          <View style={{ flex: 1 }}>
            <Txt v="title">{t.name}</Txt>
            <Txt v="small">{t.desc}</Txt>
          </View>
          {t.mic && <Txt v="label">MIC</Txt>}
        </Pressable>
      ))}
    </ScrollView>
  );
}
