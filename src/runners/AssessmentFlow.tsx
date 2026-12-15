import React, { useState } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Txt } from '@/ui/Txt';
import { Btn, Chip, Hair, TopBar, Bar } from '@/ui/kit';
import { Glyph } from '@/ui/Glyph';
import { ScoreRing } from '@/ui/viz';
import { C, DISC_COLOR, R, scoreColor } from '@/ui/theme';
import { ASSESSMENTS, placementFrom } from '@/exercises/assessments';
import { getExercise } from '@/exercises/library';
import { Discipline, DISCIPLINE_INFO, LEVEL_NAMES, Level } from '@/exercises/types';
import { useApp } from '@/state/app';
import { ExerciseFlow } from './ExerciseFlow';
import type { RunResult } from './common';

const SELF: { level: Level; title: string; blurb: string }[] = [
  { level: 1, title: 'Beginner', blurb: 'New to this, or still building the basics.' },
  { level: 2, title: 'Intermediate', blurb: 'Comfortable with fundamentals; working on control and variety.' },
  { level: 3, title: 'Advanced', blurb: 'Strong technique and knowledge; refining details.' },
];

export function AssessmentFlow({ discipline }: { discipline: Discipline }) {
  const app = useApp();
  const def = ASSESSMENTS[discipline];
  const color = DISC_COLOR[discipline];
  const [phase, setPhase] = useState<'intro' | 'calib' | 'stage' | 'between' | 'done' | 'self'>('intro');
  const [stage, setStage] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const [nonce, setNonce] = useState(0);

  const saveAndFinish = async (sc: number[], self?: Level) => {
    const p = self ? { level: self, rating: self === 1 ? 20 : self === 2 ? 50 : 78, stageScores: [] as number[] } : placementFrom(sc);
    await app.recordAssessment({ discipline, level: p.level, rating: p.rating, stageScores: p.stageScores, takenAt: Date.now(), selfReported: !!self });
    setScores(sc);
    setPhase('done');
  };

  const stageDone = (r: RunResult) => {
    const next = [...scores, r.score];
    setScores(next);
    // stop early when a stage is clearly out of reach
    if (stage + 1 >= def.stages.length || r.score < 45) saveAndFinish(next);
    else { setPhase('between'); setStage(stage + 1); }
  };

  if (phase === 'intro') {
    return (
      <View style={{ flex: 1 }}>
        <TopBar title="Placement" accent={color} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          <Glyph d={discipline} color={color} size={30} />
          <Txt v="display" style={{ marginTop: 12, fontSize: 38, lineHeight: 42 }}>{def.title}</Txt>
          <Txt v="body" style={{ marginTop: 8, fontSize: 16 }}>{def.blurb}</Txt>
          <Hair style={{ marginVertical: 22 }} />
          <Txt v="label" style={{ marginBottom: 12 }}>Three short stages, rising in difficulty</Txt>
          {def.stages.map((s, i) => {
            const ex = getExercise(s.exerciseId)!;
            return (
              <View key={i} style={{ flexDirection: 'row', gap: 14, marginBottom: 14 }}>
                <Txt v="num" color={color} style={{ width: 22 }}>{String(i + 1).padStart(2, '0')}</Txt>
                <View style={{ flex: 1 }}>
                  <Txt v="h2">{ex.title}</Txt>
                  <Txt v="small">{LEVEL_NAMES[s.level]} · {ex.summary}</Txt>
                </View>
              </View>
            );
          })}
          <Txt v="small" style={{ marginTop: 6 }}>If a stage is clearly too hard, the test stops there. About {def.minutes} minutes. Your level in {DISCIPLINE_INFO[discipline].name} is set independently of every other discipline.</Txt>
        </ScrollView>
        <View style={{ gap: 10 }}>
          <Btn label="Begin placement" kind="accent" color={color} onPress={() => setPhase(def.calibration ? 'calib' : 'stage')} testID="begin-placement" />
          <Btn label="Set my level myself" kind="ghost" onPress={() => setPhase('self')} testID="self-assess" />
        </View>
      </View>
    );
  }

  if (phase === 'self') {
    return (
      <View style={{ flex: 1 }}>
        <TopBar title="Self-assessment" accent={color} onBack={() => setPhase('intro')} />
        <Txt v="title" style={{ marginTop: 8 }}>Where would you place yourself in {DISCIPLINE_INFO[discipline].name.toLowerCase()}?</Txt>
        <View style={{ gap: 10, marginTop: 20 }}>
          {SELF.map((s) => (
            <Pressable key={s.level} testID={`self-${s.level}`} accessibilityRole="button" accessibilityLabel={s.title} onPress={() => saveAndFinish([], s.level)} style={{ padding: 16, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface }}>
              <Txt v="h2">{s.title}</Txt>
              <Txt v="body" style={{ marginTop: 2 }}>{s.blurb}</Txt>
            </Pressable>
          ))}
        </View>
        <Txt v="small" style={{ marginTop: 16 }}>You can retake the full placement at any time.</Txt>
      </View>
    );
  }

  if (phase === 'calib') {
    const ex = getExercise(def.calibration!.exerciseId)!;
    return (
      <View style={{ flex: 1 }}>
        <TopBar title="Calibration" accent={color} />
        <ExerciseFlow key="calib" ex={ex} source="assessment" onComplete={() => setPhase('stage')} onMicDenied={() => {}} />
      </View>
    );
  }

  if (phase === 'between') {
    const s = def.stages[stage];
    const ex = getExercise(s.exerciseId)!;
    return (
      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <TopBar title="Placement" accent={color} />
        <View style={{ alignItems: 'center' }}>
          <Txt v="label">Stage {stage + 1} of {def.stages.length}</Txt>
          <Txt v="display" style={{ textAlign: 'center', marginTop: 10 }}>{ex.title}</Txt>
          <Txt v="body" style={{ marginTop: 8, textAlign: 'center' }}>{LEVEL_NAMES[s.level]} — stage {stage} score <Txt v="body" color={scoreColor(scores[stage - 1] ?? 0)}>{scores[stage - 1] ?? 0}</Txt></Txt>
        </View>
        <Btn label="Continue" kind="accent" color={color} onPress={() => { setNonce((n) => n + 1); setPhase('stage'); }} testID="continue" />
      </View>
    );
  }

  if (phase === 'stage') {
    const s = def.stages[stage];
    const ex = getExercise(s.exerciseId)!;
    return (
      <View style={{ flex: 1 }}>
        <TopBar title={`Stage ${stage + 1} / ${def.stages.length}`} accent={color} />
        <View style={{ marginBottom: 12 }}><Bar value={stage / def.stages.length} color={color} /></View>
        <ExerciseFlow key={`${stage}-${nonce}`} ex={ex} source="assessment" trim={s.items} onComplete={stageDone} />
      </View>
    );
  }

  const asm = app.assessments.filter((a) => a.discipline === discipline).slice(-1)[0];
  const p = asm ?? { level: 1 as Level, rating: 0, stageScores: [] as number[] };
  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Your placement" accent={color} onBack={() => router.replace(`/discipline/${discipline}`)} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24, alignItems: 'center' }}>
        <Txt v="label" style={{ marginTop: 14 }}>{DISCIPLINE_INFO[discipline].name}</Txt>
        <Txt v="display" style={{ marginTop: 8 }} testID="placement-level">{LEVEL_NAMES[p.level]}</Txt>
        <View style={{ marginTop: 18 }}><ScoreRing score={p.rating} color={color} size={130} /></View>
        <Txt v="small" style={{ marginTop: 8 }}>{asm?.selfReported ? 'self-assessed' : 'rating from your three stages'}</Txt>
        {!asm?.selfReported && (
          <View style={{ alignSelf: 'stretch', marginTop: 22 }}>
            {def.stages.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line }}>
                <Txt v="body">{LEVEL_NAMES[s.level]} material</Txt>
                <Txt v="num" color={scores[i] !== undefined ? scoreColor(scores[i]) : C.textMute}>{scores[i] !== undefined ? scores[i] : '—'}</Txt>
              </View>
            ))}
          </View>
        )}
        <Txt v="body" style={{ marginTop: 20, textAlign: 'center' }}>Exercises in {DISCIPLINE_INFO[discipline].name.toLowerCase()} will now start at {LEVEL_NAMES[p.level].toLowerCase()} level. Everything remains open in free practice.</Txt>
      </ScrollView>
      <Btn label="Open curriculum" kind="accent" color={color} onPress={() => router.replace(`/discipline/${discipline}`)} testID="open-curriculum" />
    </View>
  );
}
void Chip;
