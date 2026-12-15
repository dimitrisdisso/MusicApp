import React from 'react';
import { View, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Screen, Hair, Btn, Section, Chip } from '@/ui/kit';
import { Txt } from '@/ui/Txt';
import { Glyph } from '@/ui/Glyph';
import { C, DISC_COLOR, S } from '@/ui/theme';
import { useApp } from '@/state/app';
import { planProgress } from '@/engine/plan';
import { streak, weekMinutes, dayKey } from '@/engine/progress';
import { getExercise } from '@/exercises/library';
import { DISCIPLINES, DISCIPLINE_INFO, LEVEL_NAMES, LEVEL_NAMES as LN } from '@/exercises/types';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function Stat({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Txt v="label">{label}</Txt>
      <Txt v="title" style={{ fontSize: 34, lineHeight: 38, marginTop: 4 }}>{value}<Txt v="small"> {unit}</Txt></Txt>
    </View>
  );
}

export default function Today() {
  const app = useApp();
  const d = new Date();
  const nowMs = Date.now();
  const st = streak(app.attempts, nowMs);
  const week = weekMinutes(app.attempts, nowMs);
  const todayMin = Math.round(week[6].minutes);
  const weekTotal = Math.round(week.reduce((a, b) => a + b.minutes, 0));
  const plan = app.plan ? planProgress(app.plan, app.attempts) : [];
  const doneCount = plan.filter((p) => p.done).length;
  const unassessed = DISCIPLINES.filter((x) => !app.stats[x].assessed);
  const personalized = app.settings.mode === 'personalized';
  const recent = [...new Set(app.attempts.filter((a) => a.source !== 'assessment').map((a) => a.exerciseId))].slice(0, 4);

  return (
    <Screen>
      <View style={{ paddingTop: 18 }}>
        <Txt v="label">{DAYS[d.getDay()]}</Txt>
        <Txt v="display" testID="date">{d.getDate()} {MONTHS[d.getMonth()]}</Txt>
      </View>

      <View style={{ flexDirection: 'row', marginTop: 20, backgroundColor: C.surface, borderRadius: 10, padding: 3 }}>
        {(['personalized', 'free'] as const).map((m) => (
          <Pressable key={m} testID={`mode-${m}`} accessibilityRole="button" accessibilityLabel={m === 'free' ? 'Free practice' : 'Personalized training'} onPress={() => app.updateSettings({ mode: m })}
            style={{ flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center', backgroundColor: app.settings.mode === m ? C.surface3 : 'transparent' }}>
            <Txt v="small" color={app.settings.mode === m ? C.text : C.textMute} style={{ fontFamily: 'Inter_500Medium' }}>{m === 'free' ? 'Free practice' : 'Personalized'}</Txt>
          </Pressable>
        ))}
      </View>

      <View style={{ flexDirection: 'row', marginTop: 26, gap: 12 }}>
        <Stat label="Streak" value={st} unit={st === 1 ? 'day' : 'days'} />
        <Stat label="Today" value={todayMin} unit="min" />
        <Stat label="This week" value={weekTotal} unit="min" />
      </View>

      {unassessed.length > 0 && (
        <Section title={`Find your level · ${6 - unassessed.length}/6`}>
          <Txt v="body" style={{ marginBottom: 6 }}>Each discipline is placed on its own — a strong guitarist can still be a beginner at ear training.</Txt>
          {unassessed.map((x) => (
            <Pressable key={x} testID={`placement-${x}`} accessibilityRole="button" accessibilityLabel={`Take ${DISCIPLINE_INFO[x].name} placement`} onPress={() => router.push(`/assessment/${x}`)}>
              <Hair />
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 14 }}>
                <Glyph d={x} color={DISC_COLOR[x]} size={26} />
                <View style={{ flex: 1 }}>
                  <Txt v="h2">{DISCIPLINE_INFO[x].name}</Txt>
                  <Txt v="small">Placement · ~{x === 'songwriting' ? 8 : x === 'guitar' ? 6 : x === 'vocals' ? 5 : 4} min</Txt>
                </View>
                <Txt v="small" color={DISC_COLOR[x]} style={{ fontFamily: 'Inter_500Medium' }}>Start ›</Txt>
              </View>
            </Pressable>
          ))}
          <Hair />
        </Section>
      )}

      {personalized ? (
        <Section title={`Today’s setlist · ${plan.reduce((a, b) => a + b.minutes, 0)} min`} right={<Txt v="num" color={C.textMute}>{doneCount}/{plan.length} done</Txt>}>
          {plan.length === 0 && <Txt v="body">All disciplines are switched off. Choose priorities in Settings to get a plan.</Txt>}
          {plan.map((p, i) => {
            const ex = getExercise(p.exerciseId)!;
            const color = DISC_COLOR[ex.discipline];
            return (
              <Pressable key={p.exerciseId} testID={`plan-${i}`} accessibilityRole="button" accessibilityLabel={`${ex.title}${p.done ? ', done' : ''}`} onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: ex.id, src: 'plan' } })}>
                <Hair />
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12, opacity: p.done ? 0.5 : 1 }}>
                  <Txt v="num" color={C.textMute} style={{ width: 24 }}>{String(i + 1).padStart(2, '0')}</Txt>
                  <View style={{ width: 3, alignSelf: 'stretch', backgroundColor: color, borderRadius: 2 }} />
                  <View style={{ flex: 1 }}>
                    <Txt v="h2" numberOfLines={1}>{ex.title}</Txt>
                    <Txt v="small" numberOfLines={1}>{DISCIPLINE_INFO[ex.discipline].name} · {p.reason}</Txt>
                  </View>
                  {p.done ? <Txt v="small" color={C.good}>✓</Txt> : <Txt v="num" color={C.textMute}>{p.minutes}′</Txt>}
                </View>
              </Pressable>
            );
          })}
          <Hair />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            {plan.find((p) => !p.done) && <Btn label={doneCount ? 'Continue setlist' : 'Start setlist'} kind="primary" style={{ flex: 2 }} testID="start-plan" onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: plan.find((p) => !p.done)!.exerciseId, src: 'plan' } })} />}
            <Btn label="Shuffle" kind="secondary" style={{ flex: 1 }} onPress={() => app.regeneratePlan()} testID="shuffle" />
          </View>
          <Pressable onPress={() => router.push('/(tabs)/settings')} style={{ marginTop: 14 }}><Txt v="small" color={C.textDim}>Plan length {app.settings.dailyMinutes} min · adjust time and priorities ›</Txt></Pressable>
        </Section>
      ) : (
        <Section title="Free practice">
          <Txt v="body">Nothing is scheduled and nothing is locked. Pick any exercise in any discipline.</Txt>
          <Btn label="Browse all disciplines" kind="primary" style={{ marginTop: 16 }} onPress={() => router.push('/(tabs)/practice')} testID="browse" />
          {recent.length > 0 && (
            <View style={{ marginTop: 24 }}>
              <Txt v="label" style={{ marginBottom: 6 }}>Recent</Txt>
              {recent.map((id) => {
                const ex = getExercise(id)!;
                return (
                  <Pressable key={id} onPress={() => router.push({ pathname: '/exercise/[id]', params: { id, src: 'free' } })}>
                    <Hair />
                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 12 }}>
                      <Glyph d={ex.discipline} color={DISC_COLOR[ex.discipline]} size={22} />
                      <Txt v="h2" style={{ flex: 1 }}>{ex.title}</Txt>
                      <Chip label={LN[ex.level]} />
                    </View>
                  </Pressable>
                );
              })}
              <Hair />
            </View>
          )}
        </Section>
      )}
    </Screen>
  );
}
void S; void LEVEL_NAMES; void dayKey;
