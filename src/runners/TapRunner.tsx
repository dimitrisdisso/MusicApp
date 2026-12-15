import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Bar, LevelMeter, Chip, thud } from '@/ui/kit';
import { RhythmLane } from '@/ui/viz';
import { C, R, F } from '@/ui/theme';
import { getEngine } from '@/audio/engine';
import type { TapSession } from '@/exercises/types';
import { buildTapTimeline } from '@/engine/tapPlan';
import { scoreTaps, scoreTapsAligned, mean } from '@/dsp/analysis';
import { RunnerProps, useMic, useTicker, sleep, now } from './common';
import { publish } from '@/audio/testHooks';

export function TapRunner({ session, color, micOffsetMs, onDone }: RunnerProps<TapSession>) {
  const tl = useMemo(() => buildTapTimeline(session), [session]);
  const isMic = session.input === 'mic';
  const mic = useMic({ gate: 0.01 }, isMic);
  const tNow = useTicker(30);
  const taps = useRef<number[]>([]);
  const [tapCount, setTapCount] = useState(0);
  const [flash, setFlash] = useState(0);
  const start = useRef<number | null>(null);
  const alive = useRef(true);
  const t0 = useRef(now());
  const [began, setBegan] = useState(false);

  const ready = !isMic || mic.started;

  useEffect(() => { alive.current = true; return () => { alive.current = false; getEngine().stopAll(); }; }, []);

  useEffect(() => {
    if (!ready || began) return;
    setBegan(true);
    (async () => {
      const eng = getEngine();
      await eng.prepare();
      const h = eng.play(tl.audio, 250);
      start.current = h.startPerf;
      publish('tap', { startPerf: h.startPerf, expectedMs: tl.expected.map((e) => e.sec * 1000), totalSec: tl.totalSec, input: session.input });
      await sleep(tl.totalSec * 1000 + 600);
      if (alive.current) finish();
    })();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // mic onsets → taps
  useEffect(() => {
    if (!isMic) return;
    const id = setInterval(() => {
      const o = mic.onsets.current;
      while (o.length) { taps.current.push(o.shift()!); setTapCount((c) => c + 1); setFlash(now()); }
    }, 20);
    return () => clearInterval(id);
  }, [isMic]); // eslint-disable-line react-hooks/exhaustive-deps

  const onTap = () => {
    if (start.current === null) return;
    thud();
    taps.current.push(now() + micOffsetMs);
    setTapCount((c) => c + 1);
    setFlash(now());
  };

  const finish = () => {
    const s0 = start.current ?? now();
    const rounds = Array.from({ length: session.rounds }, (_, r) => r);
    const per = rounds.map((r) => {
      const exp = tl.expected.filter((e) => e.round === r).map((e) => s0 + e.sec * 1000);
      const bars = tl.bars.filter((b) => b.kind === 'user' && b.round === r);
      const a = s0 + bars[0].startSec * 1000 - session.tolMs * 1.5;
      const b = s0 + (bars[bars.length - 1].startSec + bars[bars.length - 1].barSec) * 1000 + session.tolMs * 1.5;
      const mine = taps.current.filter((t) => t >= a && t <= b);
      const res = isMic ? scoreTapsAligned(exp, mine, session.tolMs) : { ...scoreTaps(exp, mine, session.tolMs), shiftMs: 0 };
      return { bpm: bars[0].bpm, ...res };
    });
    const score = Math.round(mean(per.map((p) => p.score)));
    const hits = per.reduce((a, p) => a + p.hits, 0);
    const total = per.reduce((a, p) => a + p.hits + p.misses, 0);
    const errs = per.map((p) => p.meanErrMs);
    const bias = Math.round(mean(errs));
    const notes: string[] = [];
    notes.push(`${hits} of ${total} hits landed in the timing window.`);
    if (!isMic) notes.push(Math.abs(bias) < 10 ? 'Your timing is centred on the beat.' : `You tend to play ${Math.abs(bias)} ms ${bias > 0 ? 'late (dragging)' : 'early (rushing)'}.`);
    const sd = Math.round(mean(per.map((p) => p.stdErrMs)));
    notes.push(`Consistency: ±${sd} ms spread between hits${sd > 45 ? ' — slow down and lock onto the pulse' : ''}.`);
    if (isMic) {
      const sh = Math.round(mean(per.map((p) => p.shiftMs)));
      notes.push(`Microphone delay of about ${sh} ms was detected and subtracted — only your consistency was scored.`);
    }
    if (session.bpmStep) {
      const clean = per.filter((p) => p.score >= 70).map((p) => p.bpm);
      notes.push(clean.length ? `Top clean tempo: ${Math.max(...clean)} BPM.` : 'No round reached a clean 70 — try starting slower.');
    }
    onDone({ score, durationSec: (now() - t0.current) / 1000, notes, detail: { perRound: per.map((p) => ({ bpm: p.bpm, score: p.score, mean: p.meanErrMs, std: p.stdErrMs })), bias } });
  };

  // ---- live state derived from the clock
  const el = start.current === null ? -1 : (tNow - start.current) / 1000;
  const bar = tl.bars.find((b) => el >= b.startSec && el < b.startSec + b.barSec) ?? null;
  const phasePos = bar ? (el - bar.startSec) / bar.barSec : null;
  const label = !began || el < 0 ? 'Get ready' : !bar ? 'Finished' : bar.kind === 'count' ? 'Count-in' : bar.kind === 'demo' ? 'Listen' : bar.clickOn ? 'Your turn' : 'Click off — keep the beat';
  const barIdxInRound = bar ? tl.bars.filter((b) => b.round === bar.round && b.kind === bar.kind).indexOf(bar) : 0;
  const round = bar && bar.round >= 0 ? bar.round : 0;
  const hitsInBar = bar && start.current !== null
    ? taps.current.filter((t) => t >= start.current! + bar.startSec * 1000 - 40 && t < start.current! + (bar.startSec + bar.barSec) * 1000 + 40).map((t) => {
        const pos = ((t - start.current! - bar.startSec * 1000) / (bar.barSec * 1000)) * session.beatsPerBar;
        const exp = session.user.map((u) => u).reduce((best, u) => (Math.abs(u - pos) < Math.abs(best - pos) ? u : best), session.user[0]);
        const spb = bar.barSec / session.beatsPerBar;
        return { pos: Math.max(0, Math.min(session.beatsPerBar - 0.001, pos)), err: bar.kind === 'user' ? (pos - exp) * spb * 1000 : null };
      })
    : [];
  const mAny = mic.frames.current[mic.frames.current.length - 1];
  const progress = start.current === null ? 0 : Math.max(0, Math.min(1, el / tl.totalSec));

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <View style={{ flex: 1 }}><Bar value={progress} color={color} /></View>
        <Txt v="num" style={{ color: C.textMute }}>{bar && bar.round >= 0 ? `round ${round + 1}/${session.rounds}` : ''}</Txt>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
        <View style={{ alignItems: 'center', marginBottom: 12 }}>
          <Txt v="label" color={bar?.kind === 'user' ? color : C.textMute} testID="status">{label}</Txt>
          <Txt v="display" style={{ fontSize: 46, lineHeight: 50, marginTop: 4 }}>{bar ? Math.round(bar.bpm) : session.bpm}<Txt v="small"> BPM</Txt></Txt>
          {session.label ? <Chip label={session.label} color={color} /> : null}
        </View>
        <RhythmLane beatsPerBar={session.beatsPerBar} expected={session.user} guide={session.guide?.map((g) => g.pattern)} hits={bar?.kind === 'user' || bar?.kind === 'demo' ? hitsInBar : []} playhead={phasePos} color={color} gridDiv={session.gridDiv} height={96} showExpected={bar?.kind !== 'count'} />
        <Txt v="small" style={{ textAlign: 'center', marginTop: 8 }}>
          {session.echo ? 'Hear the pattern, then repeat it' : session.silentFromBar !== undefined ? 'The click fades — the beat stays with you' : session.guide ? 'Tap the ringed positions — the diamonds show the guide layer' : 'Tap on every ringed position'}
          {bar?.kind === 'user' ? `  ·  bar ${barIdxInRound + 1}/${session.bars}` : ''}
        </Txt>

        <View style={{ marginTop: 18 }}>
          {isMic ? (
            <View style={{ height: 150, borderRadius: R.lg, borderWidth: 1, borderColor: now() - flash < 120 ? color : C.line, backgroundColor: now() - flash < 120 ? color + '22' : C.surface, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20 }}>
              <Txt v="h2">Play your guitar</Txt>
              <View style={{ width: '100%' }}><LevelMeter level={Math.min(1, (mAny?.rms ?? 0) * 7)} color={color} /></View>
              <Txt v="small">{mic.error ? mic.error : `${tapCount} ${tapCount === 1 ? "pick" : "picks"} detected`}</Txt>
            </View>
          ) : (
            <View testID="tap-pad" accessible accessibilityRole="button" accessibilityLabel="Tap pad" onStartShouldSetResponder={() => true} onResponderGrant={onTap}
              style={{ height: 170, borderRadius: R.lg, borderWidth: 1, borderColor: now() - flash < 90 ? color : C.line, backgroundColor: now() - flash < 90 ? color + '2A' : C.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Txt v="title" style={{ fontFamily: F.display, fontSize: 34 }}>Tap</Txt>
              <Txt v="small" style={{ marginTop: 4 }}>{tapCount} {tapCount === 1 ? "tap" : "taps"}</Txt>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
