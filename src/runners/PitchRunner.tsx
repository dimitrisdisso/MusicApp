import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn, Bar, LevelMeter, Chip } from '@/ui/kit';
import { PitchTrace, CentsNeedle, Fretboard, ChordBox, TracePoint } from '@/ui/viz';
import { C, scoreColor } from '@/ui/theme';
import { getEngine } from '@/audio/engine';
import type { AudioEvent } from '@/audio/types';
import { Frame } from '@/dsp/pipeline';
import { scoreHold, scoreGlide, scoreBend, scoreVibrato, scoreChord, centsOff, mean } from '@/dsp/analysis';
import type { PitchSession, PitchStep } from '@/exercises/types';
import { seq, strum, totalDuration } from '@/exercises/cues';
import { midiName, shapeMidi } from '@/music/theory';
import { RunnerProps, useMic, useTicker, sleep, now, RunResult } from './common';
import { publish } from '@/audio/testHooks';

interface StepResult {
  score: number;
  missed?: boolean;
  meanCents?: number;
  stdCents?: number;
  extra?: string;
}

const GRACE: Record<PitchStep['kind'], number> = { hold: 300, glide: 0, bend: 0, vibrato: 500, chord: 350 };

const refEvents = (s: PitchStep, instr: 'voice' | 'guitar'): AudioEvent[] => {
  const voice = instr === 'guitar' ? 'pluck' : 'tone';
  switch (s.kind) {
    case 'hold': return [{ t: 0, dur: Math.min(1.4, s.ms / 1000), midi: s.midi, voice, gain: 0.6 }];
    case 'chord': return s.shape ? strum(shapeMidi(s.shape), 1.6) : [];
    case 'bend': return seq([s.midi, s.midi + (s.semis ?? 2)], 0.9, 0.1, 'tone');
    case 'vibrato': return [{ t: 0, dur: 1.2, midi: s.midi, voice, gain: 0.6 }];
    case 'glide': return [{ t: 0, dur: s.ms / 1000, midi: s.midi, toMidi: s.toMidi, voice: 'glide', gain: 0.5 }];
  }
};

export function PitchRunner({ session, color, micOffsetMs, a4, onDone }: RunnerProps<PitchSession>) {
  const { frames, started, error } = useMic({ chroma: session.chroma, minHz: 70, maxHz: session.instrument === 'guitar' ? 1400 : 900, a4 }, true);
  const tNow = useTicker(24);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<'wait' | 'melody' | 'ref' | 'listen' | 'scoring' | 'feedback' | 'count'>('wait');
  const [last, setLast] = useState<StepResult | null>(null);
  const [done, setDone] = useState<StepResult[]>([]);
  const alive = useRef(true);
  const trig = useRef<number | null>(null);
  const ignoreUntil = useRef(0);
  const stepRef = useRef<PitchStep>(session.steps[0]);
  const t0 = useRef(now());
  const paced = session.paced;
  const guitar = session.instrument === 'guitar';
  const step = session.steps[Math.min(idx, session.steps.length - 1)];
  stepRef.current = step;
  publish('step', { step, phase, instrument: session.instrument, paced: !!paced, idx });

  useEffect(() => { alive.current = true; return () => { alive.current = false; getEngine().stopAll(); }; }, []);

  const finish = (results: StepResult[]) => {
    const unheard = results.filter((r) => r.missed).length;
    if (results.length && unheard / results.length >= 0.5) {
      onDone({ score: 0, durationSec: (now() - t0.current) / 1000, inconclusive: true, detail: { steps: [] },
        notes: ['Not enough clear audio to judge this attempt, so nothing was scored or saved.', 'Move closer to the mic, reduce background noise, play or sing steadily, and try again.'] });
      return;
    }
    const score = Math.round(mean(results.map((r) => r.score)));
    const holds = results.filter((r) => r.meanCents !== undefined && !r.missed);
    const notes: string[] = [];
    if (holds.length >= 2) {
      const bias = Math.round(mean(holds.map((r) => r.meanCents!)));
      if (Math.abs(bias) >= 8) notes.push(`You tend to be ${Math.abs(bias)}¢ ${bias > 0 ? 'sharp' : 'flat'} on average — aim ${bias > 0 ? 'a touch lower' : 'a touch higher'}.`);
      else notes.push('Your pitch centre is accurate — no sharp or flat tendency.');
      const wob = Math.round(mean(holds.map((r) => r.stdCents ?? 0)));
      notes.push(`Pitch steadiness: ±${wob}¢ wobble within notes${wob > 25 ? ' — try a calmer, more supported tone' : ''}.`);
    }
    const missed = results.filter((r) => r.missed).length;
    if (missed) notes.push(`${missed} note${missed > 1 ? 's' : ''} not detected — check your mic level and distance.`);
    results.filter((r) => r.extra).slice(0, 3).forEach((r) => notes.push(r.extra!));
    const res: RunResult = {
      score, durationSec: (now() - t0.current) / 1000, notes,
      detail: { steps: results.map((r) => r.score), meanCents: holds.length ? Math.round(mean(holds.map((r) => r.meanCents!))) : null },
    };
    onDone(res);
  };

  const findTrigger = (from: number, kind: PitchStep['kind']): number | null => {
    const fs = frames.current;
    let run = 0, firstT = 0;
    for (const f of fs) {
      if (f.t < from) continue;
      if (kind === 'chord') { if (f.rms > 0.02) return f.t - 30; continue; }
      if (f.midi !== null) { if (run === 0) firstT = f.t; run++; if (run >= 3) return firstT - 30; } else run = 0;
    }
    return null;
  };

  const evaluate = (s: PitchStep, win: Frame[]): StepResult => {
    switch (s.kind) {
      case 'hold': { const r = scoreHold(win, s.midi, session.tolerance, session.octaveAgnostic); return { score: r.score, meanCents: r.meanCents, stdCents: r.stdCents, missed: r.voiced < 0.25 }; }
      case 'glide': { const r = scoreGlide(win, (u) => s.midi + (s.toMidi! - s.midi) * u, Math.max(session.tolerance, 70), session.octaveAgnostic); return { score: r.score, meanCents: r.meanCents, stdCents: r.stdCents }; }
      case 'bend': { const r = scoreBend(win, s.midi, s.semis ?? 2); return { score: r.score, extra: `Bend: reached ${(r.reachedCents / 100).toFixed(1)} of ${(r.targetCents / 100).toFixed(1)} semitones.` }; }
      case 'vibrato': { const r = scoreVibrato(win, s.vib!); return { score: r.score, extra: `Vibrato: ${r.rateHz} Hz, depth ±${r.depthCents}¢ (target ${s.vib!.minRate}–${s.vib!.maxRate} Hz, ±${s.vib!.minDepth}–${s.vib!.maxDepth}¢).` }; }
      case 'chord': { const r = scoreChord(win, s.pcs!); return { score: r.score, extra: r.score < 60 ? `${s.label}: some strings may be muted or out of tune.` : undefined }; }
    }
  };

  // ------------------------------------------------------------ free (unpaced) mode
  const runStep = async (s: PitchStep): Promise<StepResult> => {
    const eng = getEngine();
    trig.current = null;
    if (s.preview?.length) {
      setPhase('melody');
      const ev = seq(s.preview, 0.55, 0.05);
      eng.play(ev, 60);
      const d = totalDuration(ev) * 1000 + 450;
      ignoreUntil.current = now() + d;
      await sleep(d);
    }
    if ((s.ref ?? session.reference) && !session.recall && s.kind !== 'glide') {
      setPhase('ref');
      const ev = refEvents(s, session.instrument);
      eng.play(ev, 60);
      const d = totalDuration(ev) * 1000 + 450;
      ignoreUntil.current = now() + d;
      await sleep(d);
    }
    if (!alive.current) return { score: 0 };
    setPhase('listen');
    const from = Math.max(now(), ignoreUntil.current);
    let t: number | null = null;
    if (s.kind === 'glide') {
      eng.play(refEvents(s, session.instrument), 80);
      t = now() + 80;
    } else {
      const deadline = from + (session.waitMs ?? (s.kind === 'bend' ? 10000 : 8000));
      while (alive.current && now() < deadline) {
        t = findTrigger(from, s.kind);
        if (t !== null) break;
        await sleep(30);
      }
    }
    if (!alive.current) return { score: 0 };
    if (t === null) return { score: 0, missed: true };
    trig.current = t;
    setPhase('scoring');
    while (alive.current && now() < t + s.ms + 150) await sleep(40);
    const win = frames.current.filter((f) => f.t >= t! + GRACE[s.kind] && f.t <= t! + s.ms);
    return evaluate(s, win);
  };

  // ------------------------------------------------------------ paced mode (riffs, licks)
  const runPaced = async () => {
    const eng = getEngine();
    const bpm = paced!.bpm;
    const spb = 60 / bpm;
    const total = session.steps.reduce((a, s) => a + (s.beats ?? 1), 0);
    const clicks: AudioEvent[] = [];
    for (let b = 0; b < 4 + total; b++) clicks.push({ t: b * spb, dur: 0.05, voice: b % 4 === 0 ? 'accent' : 'click', gain: 0.75 });
    setPhase('count');
    const h = eng.play(clicks, 200);
    const start = h.startPerf + micOffsetMs;
    const starts: number[] = [];
    let cum = 4;
    for (const s of session.steps) { starts.push(start + cum * spb * 1000); cum += s.beats ?? 1; }
    const end = start + (4 + total) * spb * 1000;
    // drive the UI index from the clock
    while (alive.current && now() < end + 250) {
      const n = now();
      if (n < starts[0]) setPhase('count');
      else { setPhase('scoring'); let k = 0; while (k + 1 < starts.length && n >= starts[k + 1]) k++; setIdx(k); }
      await sleep(30);
    }
    eng.stopAll();
    const results: StepResult[] = session.steps.map((s, i) => {
      const a = starts[i], d = (s.beats ?? 1) * spb * 1000;
      const win = frames.current.filter((f) => f.t >= a + d * 0.25 && f.t <= a + d * 0.95);
      return evaluate(s, win);
    });
    return results;
  };

  useEffect(() => {
    if (!started) return;
    (async () => {
      try {
        if (paced) {
          const results = await runPaced();
          if (alive.current) finish(results);
          return;
        }
        const results: StepResult[] = [];
        for (let i = 0; i < session.steps.length && alive.current; i++) {
          setIdx(i);
          setLast(null);
          const r = await runStep(session.steps[i]);
          results.push(r);
          setLast(r);
          setDone([...results]);
          setPhase('feedback');
          await sleep(r.missed ? 1500 : 1100);
        }
        if (alive.current) finish(results);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.warn('pitch run failed', e);
      }
    })();
  }, [started]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ live display
  const lastFrame = frames.current.length ? frames.current[frames.current.length - 1] : null;
  const fresh = lastFrame && tNow - lastFrame.t < 260 ? lastFrame : null;
  const liveMidi = fresh?.midi ?? null;
  const trace: TracePoint[] = useMemo(() => frames.current.slice(-220).map((f) => ({ t: f.t, midi: f.midi })), [tNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const targetMidi = step.kind === 'bend' ? step.midi + (step.semis ?? 2) : step.midi;
  const targetFn = (t: number): number | null => {
    if (phase === 'wait' || phase === 'melody' || phase === 'ref' || phase === 'feedback') return phase === 'feedback' ? targetMidi : null;
    if (step.kind === 'glide') {
      if (trig.current === null) return step.midi;
      const u = Math.max(0, Math.min(1, (t - trig.current) / step.ms));
      return step.midi + (step.toMidi! - step.midi) * u;
    }
    return step.kind === 'chord' ? null : targetMidi;
  };
  const centre = session.octaveAgnostic || step.kind === 'glide' ? (step.kind === 'glide' ? (step.midi + step.toMidi!) / 2 : step.midi) : step.kind === 'bend' ? step.midi + (step.semis ?? 2) / 2 : step.midi;
  const span = step.kind === 'glide' ? Math.abs(step.toMidi! - step.midi) / 2 + 3 : step.kind === 'bend' ? (step.semis ?? 2) + 3 : 5;
  const cents = liveMidi !== null && step.kind !== 'chord' ? centsOff(liveMidi, step.kind === 'glide' && trig.current ? step.midi : targetMidi, session.octaveAgnostic) : null;
  const progress = trig.current && phase === 'scoring' && !paced ? Math.min(1, (tNow - trig.current) / step.ms) : 0;
  const hidden = session.recall;

  const status =
    error ? 'Microphone unavailable' :
    !started ? 'Opening microphone…' :
    phase === 'melody' ? 'Listen to the phrase' :
    phase === 'ref' ? 'Listen…' :
    phase === 'count' ? 'Count-in — get ready' :
    phase === 'listen' ? (step.kind === 'glide' ? 'Follow the guide' : step.kind === 'chord' ? 'Strum when ready' : guitar ? 'Play it' : 'Sing it') :
    phase === 'scoring' ? (step.kind === 'vibrato' ? 'Keep the vibrato going' : step.kind === 'bend' ? 'Bend and hold' : paced ? 'Play along' : 'Hold it steady') :
    phase === 'feedback' ? (last?.missed ? 'Didn’t hear anything' : 'Nice') : '';

  const hear = () => {
    const ev = step.preview?.length ? seq(step.preview, 0.55, 0.05) : refEvents(step, session.instrument);
    getEngine().play(ev, 40);
    ignoreUntil.current = now() + totalDuration(ev) * 1000 + 400;
  };

  if (error) {
    return (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Txt v="title">Microphone unavailable</Txt>
        <Txt v="body" style={{ marginTop: 8 }}>{error}</Txt>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <View style={{ flex: 1 }}><Bar value={(paced ? idx + 1 : done.length) / session.steps.length} color={color} /></View>
        <Txt v="num" style={{ color: C.textMute }} testID="progress">{Math.min(idx + 1, session.steps.length)}/{session.steps.length}</Txt>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
        <View style={{ alignItems: 'center', marginBottom: 10 }}>
          <Txt v="label" testID="status" color={phase === 'listen' || phase === 'scoring' ? color : C.textMute}>{status}</Txt>
          <Txt v="display" style={{ marginTop: 6, fontSize: hidden ? 40 : 52, lineHeight: 56 }} testID="target">{hidden ? '♪ ?' : step.label}</Txt>
          {step.sub ? <Txt v="small" style={{ marginTop: 2 }}>{step.sub}</Txt> : null}
        </View>

        {guitar && step.kind !== 'chord' && step.fret?.length ? <View style={{ marginBottom: 12 }}><Fretboard marks={step.fret.map((f) => ({ ...f, label: midiName(step.midi, false) }))} frets={12} color={color} height={118} /></View> : null}
        {step.kind === 'chord' && step.shape ? <View style={{ alignItems: 'center', marginBottom: 6 }}><ChordBox frets={step.shape} color={color} /></View> : null}

        {step.kind !== 'chord' && (
          <PitchTrace points={trace} now={tNow} windowMs={4200} target={targetFn} tolCents={session.tolerance} octaveAgnostic={session.octaveAgnostic} color={color} centre={centre} span={span} height={150} />
        )}
        {step.kind !== 'chord' && (
          <View style={{ marginTop: 10 }}>
            <CentsNeedle cents={cents} tol={Math.min(50, session.tolerance)} color={color} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
              <Txt v="num" style={{ color: C.textMute }}>{liveMidi !== null ? midiName(liveMidi) : '—'}</Txt>
              <Txt v="num" style={{ color: C.textMute }}>{cents !== null ? `${cents > 0 ? '+' : ''}${Math.round(cents)}¢` : ''}</Txt>
            </View>
          </View>
        )}
        <View style={{ marginTop: 10 }}><LevelMeter level={Math.min(1, (fresh?.rms ?? 0) * 6)} color={color} /></View>
        {progress > 0 && <View style={{ marginTop: 10 }}><Bar value={progress} color={color} height={4} /></View>}

        {last && phase === 'feedback' && (
          <View style={{ marginTop: 16, alignItems: 'center' }}>
            <Txt v="numLg" color={scoreColor(last.score)} style={{ fontSize: 48, lineHeight: 52 }} testID="stepscore">{last.score}</Txt>
            {last.meanCents !== undefined && !last.missed && Math.abs(last.meanCents) >= 8 ? <Txt v="small">{Math.abs(last.meanCents)}¢ {last.meanCents > 0 ? 'sharp' : 'flat'}</Txt> : null}
            {last.extra ? <Txt v="small" style={{ textAlign: 'center', marginTop: 4 }}>{last.extra}</Txt> : null}
          </View>
        )}
        {!paced && done.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16, justifyContent: 'center' }}>
            {done.map((r, i) => <Chip key={i} label={String(r.score)} color={scoreColor(r.score)} filled />)}
          </View>
        )}
      </ScrollView>
      {!paced && (phase === 'listen' || phase === 'scoring') && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn kind="secondary" style={{ flex: 1 }} label={hidden ? 'Hear phrase' : 'Hear it'} onPress={hear} disabled={phase === 'scoring'} />
        </View>
      )}
    </View>
  );
}
