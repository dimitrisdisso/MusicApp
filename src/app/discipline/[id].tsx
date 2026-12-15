import React from 'react';
import { View, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen, Hair, Bar, Chip, Section, TopBar, Btn } from '@/ui/kit';
import { Txt } from '@/ui/Txt';
import { Glyph } from '@/ui/Glyph';
import { ScoreRing } from '@/ui/viz';
import { C, DISC_COLOR, scoreColor } from '@/ui/theme';
import { useApp } from '@/state/app';
import { Discipline, DISCIPLINE_INFO, LEVEL_NAMES, Level, DISCIPLINES } from '@/exercises/types';
import { byDiscipline, skillName } from '@/exercises/library';

export default function DisciplineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = (DISCIPLINES.includes(id as Discipline) ? id : 'vocals') as Discipline;
  const app = useApp();
  const s = app.stats[d];
  const color = DISC_COLOR[d];
  const best = new Map<string, number>();
  app.attempts.filter((a) => a.discipline === d).forEach((a) => best.set(a.exerciseId, Math.max(best.get(a.exerciseId) ?? 0, a.score)));
  const all = byDiscipline(d);
  const order: Level[] = [s.level, ...([1, 2, 3] as Level[]).filter((l) => l !== s.level)];
  const nextLevel = s.level < 3 ? LEVEL_NAMES[(s.level + 1) as Level] : null;

  return (
    <Screen>
      <TopBar accent={color} onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/practice')} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 }}>
        <Glyph d={d} color={color} size={30} />
        <Txt v="label" color={color}>{DISCIPLINE_INFO[d].tagline}</Txt>
      </View>
      <Txt v="display" style={{ marginTop: 10 }} testID="disc-title">{DISCIPLINE_INFO[d].name}</Txt>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, marginTop: 22 }}>
        <ScoreRing score={s.rating} size={92} color={color} />
        <View style={{ flex: 1 }}>
          <Txt v="label">Level</Txt>
          <Txt v="title" style={{ fontSize: 26 }} testID="level">{s.assessed ? LEVEL_NAMES[s.level] : 'Not placed yet'}</Txt>
          {nextLevel && s.assessed ? (
            <View style={{ marginTop: 8 }}>
              <Bar value={s.levelProgress} color={color} />
              <Txt v="small" style={{ marginTop: 4 }}>{Math.round(s.levelProgress * 100)}% towards {nextLevel}</Txt>
            </View>
          ) : <Txt v="small" style={{ marginTop: 4 }}>{s.assessed ? 'Top level reached' : 'Take the placement to set your level'}</Txt>}
        </View>
      </View>

      <Btn label={s.assessed ? 'Retake placement' : 'Take placement'} kind={s.assessed ? 'secondary' : 'accent'} color={color} style={{ marginTop: 20 }} onPress={() => router.push(`/assessment/${d}`)} testID="placement" />

      <Section title="Skills">
        {s.skills.map((k) => (
          <View key={k.id}>
            <Hair />
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 12 }}>
              <Txt v="body" color={C.text} style={{ width: 150 }} numberOfLines={1}>{k.name}</Txt>
              <View style={{ flex: 1 }}><Bar value={(k.mastery ?? 0) / 100} color={color} /></View>
              <Txt v="num" color={k.mastery === null ? C.textMute : scoreColor(k.mastery)} style={{ width: 34, textAlign: 'right' }}>{k.mastery ?? '–'}</Txt>
            </View>
          </View>
        ))}
        <Hair />
      </Section>

      {order.map((lvl) => {
        const items = all.filter((e) => e.level === lvl);
        if (!items.length) return null;
        return (
          <Section key={lvl} title={`${LEVEL_NAMES[lvl]}${lvl === s.level && s.assessed ? ' · your level' : ''}`} right={<Txt v="num" color={C.textMute}>{items.length}</Txt>}>
            {items.map((e) => (
              <Pressable key={e.id} testID={`ex-${e.id}`} accessibilityRole="button" accessibilityLabel={e.title} onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: e.id, src: 'free' } })}>
                <Hair />
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Txt v="h2">{e.title}</Txt>
                    <Txt v="small" numberOfLines={1}>{skillName(d, e.skill)} · {e.minutes} min{e.needs.includes('mic') ? ' · mic' : ''}</Txt>
                  </View>
                  {best.has(e.id) ? <Txt v="num" color={scoreColor(best.get(e.id)!)}>{best.get(e.id)}</Txt> : <Txt v="small" color={C.textMute}>›</Txt>}
                </View>
              </Pressable>
            ))}
            <Hair />
          </Section>
        );
      })}
    </Screen>
  );
}
void Chip;
