import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn, Bar, LevelMeter } from '@/ui/kit';
import { C, scoreColor } from '@/ui/theme';
import { scoreBreath, mean } from '@/dsp/analysis';
import type { BreathSession } from '@/exercises/types';
import { RunnerProps, useMic, useTicker, now } from './common';

export function BreathRunner({ session, color, onDone }: RunnerProps<BreathSession>) {
  const mic = useMic({ gate: 0.008, window: 1024, hop: 512 });
  const tNow = useTicker(20);
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'live' | 'result'>('idle');
  const [results, setResults] = useState<{ score: number; seconds: number; steadiness: number }[]>([]);
  const startAt = useRef(0);
  const t0 = useRef(now());
  const doneRef = useRef(false);

  const begin = () => { startAt.current = now(); setPhase('live'); };
  const frames = () => mic.frames.current.filter((f) => f.t >= startAt.current);
  const fs = phase === 'live' ? frames() : [];
  const loud = fs.filter((f) => f.rms > 0.015);
  const lastLoud = loud.length ? loud[loud.length - 1].t : 0;
  const firstLoud = loud.length ? loud[0].t : 0;
  const elapsed = loud.length ? (Math.max(lastLoud, Math.min(tNow, lastLoud + 300)) - firstLoud) / 1000 : 0;
  const silentFor = loud.length ? tNow - lastLoud : 0;

  useEffect(() => {
    if (phase !== 'live' || doneRef.current) return;
    const ended = (loud.length > 8 && silentFor > 1100) || elapsed > session.targetSec * 1.8 || now() - startAt.current > 12000 + session.targetSec * 2000;
    if (ended) {
      doneRef.current = true;
      const r = scoreBreath(frames(), session.targetSec, 0.015);
      setResults((x) => [...x, r]);
      setPhase('result');
    }
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const next = () => {
    doneRef.current = false;
    if (round + 1 >= session.rounds) {
      const score = Math.round(mean(results.map((r) => r.score)));
      const best = Math.max(...results.map((r) => r.seconds));
      onDone({ score, durationSec: (now() - t0.current) / 1000, notes: [`Longest sustained breath: ${best} s (target ${session.targetSec} s).`, `Airflow steadiness: ${Math.round(mean(results.map((r) => r.steadiness)) * 100)}%.`], detail: { seconds: results.map((r) => r.seconds) } });
    } else { setRound(round + 1); setPhase('idle'); }
  };
  const lastRes = results[results.length - 1];

  if (mic.error) return <View style={{ flex: 1, justifyContent: 'center' }}><Txt v="title">Microphone unavailable</Txt><Txt v="body" style={{ marginTop: 8 }}>{mic.error}</Txt></View>;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <View style={{ flex: 1 }}><Bar value={(round + (phase === 'result' ? 1 : 0)) / session.rounds} color={color} /></View>
        <Txt v="num" style={{ color: C.textMute }}>{round + 1}/{session.rounds}</Txt>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {phase === 'idle' && (
          <View style={{ alignItems: 'center' }}>
            <Txt v="label">Round {round + 1}</Txt>
            <Txt v="display" style={{ marginTop: 8, textAlign: 'center' }}>Breathe in low</Txt>
            <Txt v="body" style={{ textAlign: 'center', marginTop: 10, maxWidth: 280 }}>Then release a steady “{session.sound}” for {session.targetSec} seconds. Keep the volume even from start to finish.</Txt>
          </View>
        )}
        {phase === 'live' && (
          <View style={{ alignItems: 'center', width: '100%' }}>
            <Txt v="label" color={color} testID="status">{loud.length < 3 ? `Start your “${session.sound}” when ready` : 'Keep it steady'}</Txt>
            <Txt v="numLg" style={{ fontSize: 96, lineHeight: 100, marginTop: 10 }} testID="timer">{elapsed.toFixed(1)}</Txt>
            <Txt v="small">of {session.targetSec} s</Txt>
            <View style={{ width: '100%', marginTop: 24 }}><Bar value={elapsed / session.targetSec} color={color} height={6} /></View>
            <View style={{ width: '100%', marginTop: 18 }}><LevelMeter level={Math.min(1, (mic.frames.current.slice(-1)[0]?.rms ?? 0) * 8)} color={color} /></View>
          </View>
        )}
        {phase === 'result' && lastRes && (
          <View style={{ alignItems: 'center' }}>
            <Txt v="label">Round {round + 1}</Txt>
            <Txt v="numLg" color={scoreColor(lastRes.score)} testID="stepscore">{lastRes.score}</Txt>
            <Txt v="body">{lastRes.seconds} s · steadiness {Math.round(lastRes.steadiness * 100)}%</Txt>
          </View>
        )}
      </View>
      {phase === 'idle' && <Btn label="Begin" kind="accent" color={color} onPress={begin} disabled={!mic.started} testID="begin" />}
      {phase === 'live' && <Btn label="Stop" kind="secondary" onPress={() => { doneRef.current = true; const r = scoreBreath(frames(), session.targetSec, 0.015); setResults((x) => [...x, r]); setPhase('result'); }} />}
      {phase === 'result' && <Btn label={round + 1 >= session.rounds ? 'See results' : 'Next round'} kind="accent" color={color} onPress={next} testID="next" />}
    </View>
  );
}
