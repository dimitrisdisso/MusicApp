import React from 'react';
import { View, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Screen, Hair, Bar, Section } from '@/ui/kit';
import { Txt } from '@/ui/Txt';
import { Glyph } from '@/ui/Glyph';
import { SkillRadar, WeekBars } from '@/ui/viz';
import { C, DISC_COLOR, scoreColor } from '@/ui/theme';
import { useApp } from '@/state/app';
import { DISCIPLINES, DISCIPLINE_INFO, LEVEL_NAMES, Discipline } from '@/exercises/types';
import { streak, weekMinutes } from '@/engine/progress';
import { getExercise } from '@/exercises/library';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Progress() {
  const app = useApp();
  const now = Date.now();
  const ratings = Object.fromEntries(DISCIPLINES.map((d) => [d, app.stats[d].rating])) as Record<Discipline, number>;
  const week = weekMinutes(app.attempts, now);
  const total = app.attempts.filter((a) => a.source !== 'assessment');
  const mins = Math.round(app.attempts.reduce((a, b) => a + b.durationSec, 0) / 60);
  const recent = app.attempts.slice(0, 8);
  return (
    <Screen>
      <View style={{ paddingTop: 18 }}>
        <Txt v="label">Progress</Txt>
        <Txt v="display">Your shape</Txt>
        <Txt v="body" style={{ marginTop: 8 }}>Six independent ratings — never averaged into one.</Txt>
      </View>
      <View style={{ marginTop: 18 }}><SkillRadar ratings={ratings} /></View>

      <View style={{ flexDirection: 'row', gap: 12, marginTop: 10 }}>
        {[['Streak', streak(app.attempts, now), 'days'], ['Sessions', total.length, ''], ['Practised', mins, 'min']].map(([l, v, u]) => (
          <View key={String(l)} style={{ flex: 1 }}>
            <Txt v="label">{l}</Txt>
            <Txt v="title" style={{ fontSize: 32, lineHeight: 36, marginTop: 4 }} testID={`stat-${String(l).toLowerCase()}`}>{v}<Txt v="small"> {u}</Txt></Txt>
          </View>
        ))}
      </View>

      <Section title="Last 7 days"><WeekBars data={week} color={C.text} /></Section>

      <Section title="By discipline">
        {DISCIPLINES.map((d) => {
          const s = app.stats[d];
          const color = DISC_COLOR[d];
          const top = [...s.skills].filter((k) => k.mastery !== null).sort((a, b) => b.mastery! - a.mastery!)[0];
          const weak = [...s.skills].filter((k) => k.mastery !== null).sort((a, b) => a.mastery! - b.mastery!)[0];
          return (
            <Pressable key={d} onPress={() => router.push(`/discipline/${d}`)} accessibilityRole="button" accessibilityLabel={DISCIPLINE_INFO[d].name}>
              <Hair />
              <View style={{ paddingVertical: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Glyph d={d} color={color} size={24} />
                  <Txt v="h2" style={{ flex: 1 }}>{DISCIPLINE_INFO[d].name}</Txt>
                  <Txt v="label" color={s.assessed ? color : C.textMute}>{s.assessed ? LEVEL_NAMES[s.level] : 'Not placed'}</Txt>
                  <Txt v="num" style={{ width: 28, textAlign: 'right' }}>{s.rating}</Txt>
                </View>
                <View style={{ marginTop: 10 }}><Bar value={s.rating / 100} color={color} /></View>
                <Txt v="small" style={{ marginTop: 8 }}>
                  {s.attempts === 0 ? 'No sessions yet' : `${s.attempts} sessions · ${s.minutes} min${top ? ` · strongest: ${top.name} ${top.mastery}` : ''}${weak && weak !== top ? ` · focus: ${weak.name} ${weak.mastery}` : ''}`}
                </Txt>
              </View>
            </Pressable>
          );
        })}
        <Hair />
      </Section>

      <Section title="Recent sessions">
        {recent.length === 0 && <Txt v="body">Nothing yet. Your first session will appear here.</Txt>}
        {recent.map((a, i) => {
          const ex = getExercise(a.exerciseId);
          const dt = new Date(a.startedAt);
          return (
            <View key={(a.id ?? i) + '-' + i}>
              <Hair />
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 12 }}>
                <View style={{ width: 3, height: 30, backgroundColor: DISC_COLOR[a.discipline], borderRadius: 2 }} />
                <View style={{ flex: 1 }}>
                  <Txt v="h2" numberOfLines={1} style={{ fontSize: 14.5 }}>{ex?.title ?? a.exerciseId}</Txt>
                  <Txt v="small">{dt.getDate()} {MON[dt.getMonth()]} · {a.source === 'assessment' ? 'placement' : a.source === 'plan' ? 'setlist' : 'free practice'}</Txt>
                </View>
                <Txt v="num" color={scoreColor(a.score)}>{Math.round(a.score)}</Txt>
              </View>
            </View>
          );
        })}
        <Hair />
      </Section>
    </Screen>
  );
}
