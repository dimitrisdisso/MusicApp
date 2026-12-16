import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Txt } from '@/ui/Txt';
import { Btn, Chip, Hair, TopBar } from '@/ui/kit';
import { ScoreRing } from '@/ui/viz';
import { Glyph } from '@/ui/Glyph';
import { C, DISC_COLOR, scoreColor, scoreWord } from '@/ui/theme';
import { getEngine } from '@/audio/engine';
import { IntervalPicker } from '@/ui/IntervalPicker';
import { buildSession, trimSession, getExercise } from '@/exercises/library';
import { LEVEL_NAMES, ExerciseDef, Session } from '@/exercises/types';
import { useApp } from '@/state/app';
import { RunResult } from './common';
import { QuizRunner } from './QuizRunner';
import { BuildRunner } from './BuildRunner';
import { PitchRunner } from './PitchRunner';
import { TapRunner } from './TapRunner';
import { BreathRunner } from './BreathRunner';
import { RangeRunner } from './RangeRunner';
import { ComposeRunner } from './ComposeRunner';
import { planProgress } from '@/engine/plan';
import { skillName } from '@/exercises/library';

type Phase = 'intro' | 'run' | 'result';

export interface FlowProps {
  ex: ExerciseDef;
  source: 'free' | 'plan' | 'assessment';
  /** Assessment mode: shorten session, skip intro/result chrome, report instead of showing results. */
  trim?: number;
  embedded?: boolean;
  onComplete?: (r: RunResult) => void;
  onMicDenied?: () => void;
}

export function ExerciseFlow({ ex, source, trim, embedded, onComplete, onMicDenied }: FlowProps) {
  const app = useApp();
  const color = DISC_COLOR[ex.discipline];
  const [phase, setPhase] = useState<Phase>(embedded ? 'run' : 'intro');
  const [seed, setSeed] = useState(() => (Date.now() % 100000) + 1);
  const [result, setResult] = useState<RunResult | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [prevBest, setPrevBest] = useState<number | null>(null);
  const startedAt = useRef(Date.now());

  const session: Session = useMemo(() => {
    const s = buildSession(ex, seed, app.buildCtx);
    return trim ? trimSession(s, trim) : s;
  }, [ex, seed, trim, JSON.stringify(app.settings.intervals)]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    app.repo?.attempts({ exerciseId: ex.id }).then((a) => setPrevBest(a.length ? Math.max(...a.map((x) => x.score)) : null));
  }, [ex.id, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    const eng = getEngine();
    try { await eng.prepare(); } catch {}
    if (ex.needs.includes('mic')) {
      const m = await eng.micPermission();
      if (m !== 'granted') {
        setBlocked(m === 'denied' ? 'Microphone access was declined. Etude analyses sound on this device only — nothing is recorded or uploaded. Enable the microphone for Etude in your system settings and try again.' : 'No microphone is available on this device.');
        onMicDenied?.();
        return;
      }
    }
    startedAt.current = Date.now();
    setBlocked(null);
    setPhase('run');
  };

  useEffect(() => { if (embedded) { (async () => { await start(); })(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const finished = async (r: RunResult) => {
    if (!r.inconclusive) await app.record({ exerciseId: ex.id, discipline: ex.discipline, skill: ex.skill, level: ex.level, score: r.score, durationSec: Math.max(5, Math.round(r.durationSec)), startedAt: startedAt.current, source, detail: r.detail });
    if (onComplete) { onComplete(r); return; }
    setResult(r);
    setPhase('result');
  };

  const common = { ex, session, color, micOffsetMs: app.settings.micOffsetMs, a4: app.settings.a4, onDone: finished } as any;

  if (phase === 'intro') {
    return (
      <View style={{ flex: 1 }}>
        <TopBar title={`${ex.discipline}`} accent={color} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
            <Glyph d={ex.discipline} color={color} size={26} />
            <Chip label={LEVEL_NAMES[ex.level]} color={color} filled />
            <Chip label={skillName(ex.discipline, ex.skill)} color={C.textDim} />
          </View>
          <Txt v="display" style={{ marginTop: 14, fontSize: 38, lineHeight: 42 }} testID="title">{ex.title}</Txt>
          <Txt v="body" style={{ marginTop: 8, fontSize: 16 }}>{ex.summary}</Txt>
          <Hair style={{ marginVertical: 22 }} />
          <Txt v="label" style={{ marginBottom: 12 }}>How it works</Txt>
          {ex.instructions.map((t, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 14, marginBottom: 12 }}>
              <Txt v="num" color={color} style={{ width: 22 }}>{String(i + 1).padStart(2, '0')}</Txt>
              <Txt v="body" color={C.text} style={{ flex: 1 }}>{t}</Txt>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            <Chip label={`≈ ${ex.minutes} min`} />
            {ex.needs.includes('mic') && <Chip label="Microphone" color={color} />}
            {ex.discipline === 'ear' && <Chip label="Headphones help" />}
            {prevBest !== null && <Chip label={`Best ${prevBest}`} color={scoreColor(prevBest)} />}
          </View>
          {ex.id.startsWith('ea-int') && (
            <View style={{ marginTop: 22 }} testID="interval-picker">
              <Txt v="label" style={{ marginBottom: 10 }}>Intervals in this exercise</Txt>
              <IntervalPicker color={color} />
            </View>
          )}
          {blocked && (
            <View style={{ marginTop: 18, padding: 14, borderRadius: 10, backgroundColor: C.surface, borderLeftWidth: 3, borderLeftColor: C.warn }} testID="blocked">
              <Txt v="h2" color={C.warn}>Can’t use the microphone</Txt>
              <Txt v="body" style={{ marginTop: 4 }}>{blocked}</Txt>
            </View>
          )}
        </ScrollView>
        <Btn label={blocked ? 'Try again' : 'Start'} kind="accent" color={color} onPress={start} testID="start" />
      </View>
    );
  }

  if (phase === 'result' && result) {
    return <ResultView ex={ex} result={result} prevBest={prevBest} source={source} onRetry={() => { setSeed(seed + 1); setResult(null); setPhase('intro'); }} />;
  }

  return (
    <View style={{ flex: 1 }}>
      {!embedded && <TopBar title={ex.title} accent={color} onBack={() => { getEngine().stopAll(); router.back(); }} />}
      <View style={{ flex: 1, marginTop: embedded ? 0 : 6 }}>
        {session.type === 'quiz' && <QuizRunner {...common} />}
        {session.type === 'build' && <BuildRunner {...common} />}
        {session.type === 'pitch' && <PitchRunner {...common} />}
        {session.type === 'tap' && <TapRunner {...common} />}
        {session.type === 'breath' && <BreathRunner {...common} />}
        {session.type === 'range' && <RangeRunner {...common} />}
        {session.type === 'compose' && <ComposeRunner {...common} />}
      </View>
    </View>
  );
}

function ResultView({ ex, result, prevBest, source, onRetry }: { ex: ExerciseDef; result: RunResult; prevBest: number | null; source: string; onRetry: () => void }) {
  const app = useApp();
  const color = DISC_COLOR[ex.discipline];
  const plan = app.plan ? planProgress(app.plan, app.attempts) : [];
  const nextItem = source === 'plan' ? plan.find((p) => !p.done && p.exerciseId !== ex.id) : null;
  const nextEx = nextItem ? getExercise(nextItem.exerciseId) : null;
  const improved = prevBest !== null && result.score > prevBest;
  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Result" accent={color} onBack={() => router.back()} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24, alignItems: 'center' }}>
        <Txt v="label" style={{ marginTop: 18 }}>{ex.title}</Txt>
        {result.inconclusive ? (
          <View style={{ marginTop: 18, padding: 16, borderLeftWidth: 3, borderLeftColor: C.warn, alignSelf: 'stretch' }} testID="inconclusive">
            <Txt v="title" color={C.warn} testID="verdict">Couldn’t hear you clearly</Txt>
            <Txt v="small" style={{ marginTop: 4 }}>No score was given and nothing was saved.</Txt>
          </View>
        ) : (<>
        <View style={{ marginTop: 18 }}><ScoreRing score={result.score} color={scoreColor(result.score)} /></View>
        <Txt v="title" style={{ marginTop: 14 }} testID="verdict">{scoreWord(result.score)}</Txt>
        <Txt v="small" style={{ marginTop: 4 }}>{improved ? `New personal best · was ${prevBest}` : prevBest !== null ? `Personal best ${Math.max(prevBest, result.score)}` : 'First attempt recorded'}</Txt>
        </>)}
        {result.notes?.length ? (
          <View style={{ alignSelf: 'stretch', marginTop: 24 }}>
            <Txt v="label" style={{ marginBottom: 8 }}>What we heard</Txt>
            <Hair />
            {result.notes.map((n, i) => (
              <View key={i}><Txt v="body" color={C.text} style={{ paddingVertical: 12 }}>{n}</Txt><Hair /></View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View style={{ gap: 10 }}>
        {nextEx && <Btn label={`Next: ${nextEx.title}`} kind="accent" color={DISC_COLOR[nextEx.discipline]} onPress={() => router.replace({ pathname: '/exercise/[id]', params: { id: nextEx.id, src: 'plan' } })} testID="next-plan" />}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn label="Try again" kind="secondary" style={{ flex: 1 }} onPress={onRetry} testID="retry" />
          <Btn label="Done" kind={nextEx ? 'secondary' : 'accent'} color={color} style={{ flex: 1 }} onPress={() => router.back()} testID="done" />
        </View>
      </View>
    </View>
  );
}
