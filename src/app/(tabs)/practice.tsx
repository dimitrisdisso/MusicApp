import React from 'react';
import { View, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Screen, Hair, Bar, Chip, Section } from '@/ui/kit';
import { Txt } from '@/ui/Txt';
import { Glyph } from '@/ui/Glyph';
import { C, DISC_COLOR } from '@/ui/theme';
import { useApp } from '@/state/app';
import { DISCIPLINES, DISCIPLINE_INFO, LEVEL_NAMES } from '@/exercises/types';
import { byDiscipline } from '@/exercises/library';

export default function Practice() {
  const app = useApp();
  return (
    <Screen>
      <View style={{ paddingTop: 18 }}>
        <Txt v="label">Free practice</Txt>
        <Txt v="display">Six rooms</Txt>
        <Txt v="body" style={{ marginTop: 8 }}>Every discipline has its own curriculum, placement and statistics. Enter any of them, any time.</Txt>
      </View>
      <View style={{ marginTop: 26 }}>
        {DISCIPLINES.map((d) => {
          const s = app.stats[d];
          const color = DISC_COLOR[d];
          return (
            <Pressable key={d} testID={`room-${d}`} accessibilityRole="button" accessibilityLabel={DISCIPLINE_INFO[d].name} onPress={() => router.push(`/discipline/${d}`)}>
              <Hair />
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 18, gap: 16 }}>
                <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: color + '18', alignItems: 'center', justifyContent: 'center' }}>
                  <Glyph d={d} color={color} size={30} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                    <Txt v="title" style={{ fontSize: 24, lineHeight: 28 }}>{DISCIPLINE_INFO[d].name}</Txt>
                    <Txt v="label" color={s.assessed ? color : C.textMute}>{s.assessed ? LEVEL_NAMES[s.level] : 'Not placed'}</Txt>
                  </View>
                  <Txt v="small" style={{ marginTop: 2 }}>{DISCIPLINE_INFO[d].tagline}</Txt>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
                    <View style={{ flex: 1 }}><Bar value={s.rating / 100} color={color} /></View>
                    <Txt v="num" color={C.textMute} style={{ fontSize: 12 }}>{byDiscipline(d).length} ex</Txt>
                  </View>
                </View>
              </View>
            </Pressable>
          );
        })}
        <Hair />
      </View>
      <Section title="Your work">
        <Pressable onPress={() => router.push('/songbook')} testID="songbook-link" accessibilityRole="button" accessibilityLabel="Songbook">
          <Hair />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14 }}>
            <Txt v="h2">Songbook</Txt><Txt v="small" color={C.textDim}>Saved progressions, melodies & lyrics ›</Txt>
          </View>
          <Hair />
        </Pressable>
      </Section>
    </Screen>
  );
}
void Chip;
