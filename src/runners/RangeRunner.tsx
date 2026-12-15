import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn, LevelMeter } from '@/ui/kit';
import { C } from '@/ui/theme';
import { extremeStable } from '@/dsp/analysis';
import { midiName } from '@/music/theory';
import type { RangeSession } from '@/exercises/types';
import { RunnerProps, useMic, useTicker, now } from './common';
import { useApp } from '@/state/app';

export function RangeRunner({ color, onDone, a4 }: RunnerProps<RangeSession>) {
  const mic = useMic({ minHz: 60, maxHz: 1200, a4 });
  const tNow = useTicker(20);
  const app = useApp();
  const [phase, setPhase] = useState<'low' | 'high'>('low');
  const [listening, setListening] = useState(false);
  const [low, setLow] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const from = useRef(0);
  const t0 = useRef(now());

  const last = mic.frames.current[mic.frames.current.length - 1];
  const live = last && tNow - last.t < 260 ? last.midi : null;

  const start = () => { from.current = now(); setListening(true); setMsg(''); };
  const stop = async () => {
    const fr = mic.frames.current.filter((f) => f.t >= from.current);
    const m = extremeStable(fr, phase === 'low' ? 'low' : 'high', 700, 80);
    setListening(false);
    if (m === null) { setMsg('Couldn’t hear a steady note — hold one for a full second and try again.'); return; }
    if (phase === 'low') { setLow(m); setPhase('high'); return; }
    const lo = Math.min(low!, m), hi = Math.max(low!, m);
    await app.updateSettings({ voiceLow: Math.round(lo), voiceHigh: Math.round(hi) });
    const span = Math.round(hi - lo);
    onDone({ score: Math.min(100, span * 5), durationSec: (now() - t0.current) / 1000, notes: [`Your range: ${midiName(lo)} – ${midiName(hi)} (${span} semitones).`, 'Etude now centres vocal exercises on your voice.'], detail: { low: lo, high: hi, span } });
  };

  if (mic.error) return <View style={{ flex: 1, justifyContent: 'center' }}><Txt v="title">Microphone unavailable</Txt><Txt v="body" style={{ marginTop: 8 }}>{mic.error}</Txt></View>;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Txt v="label">Step {phase === 'low' ? 1 : 2} of 2</Txt>
        <Txt v="display" style={{ textAlign: 'center', marginTop: 8 }}>{phase === 'low' ? 'Lowest comfortable note' : 'Highest comfortable note'}</Txt>
        <Txt v="body" style={{ textAlign: 'center', marginTop: 8, maxWidth: 290 }}>{phase === 'low' ? 'Slide down on “ah” and hold the lowest note you can sing without straining.' : 'Now slide up and hold the highest note you can reach in a relaxed voice.'}</Txt>
        <Txt v="numLg" style={{ marginTop: 28, fontSize: 80 }} testID="note">{live !== null ? midiName(live) : '—'}</Txt>
        <View style={{ width: '100%', marginTop: 16 }}><LevelMeter level={Math.min(1, (last?.rms ?? 0) * 8)} color={color} /></View>
        {low !== null && <Txt v="small" style={{ marginTop: 14 }}>Lowest so far: {midiName(low)}</Txt>}
        {msg ? <Txt v="small" color={C.warn} style={{ marginTop: 10, textAlign: 'center' }}>{msg}</Txt> : null}
      </View>
      {!listening ? <Btn label={phase === 'low' ? 'Start — sing low' : 'Start — sing high'} kind="accent" color={color} onPress={start} disabled={!mic.started} testID="begin" /> : <Btn label="Done — capture note" kind="accent" color={color} onPress={stop} testID="capture" />}
    </View>
  );
}
