import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Txt } from '@/ui/Txt';
import { CentsNeedle } from '@/ui/viz';
import { LevelMeter } from '@/ui/kit';
import { C, DISC_COLOR } from '@/ui/theme';
import { ToolScreen, ChipRow, MicGate, useLiveFrames } from '@/tools/ui';
import { Tuner, TUNINGS, tuningById, stringLabels, TunerReading } from '@/dsp/tuner';
import { getEngine } from '@/audio/engine';
import { useApp } from '@/state/app';
import { midiToFreq } from '@/music/theory';

const color = DISC_COLOR.guitar;

function Live({ tuningId, mode, a4 }: { tuningId: string; mode: 'string' | 'chromatic'; a4: number }) {
  const tuning = tuningById(tuningId);
  const tuner = useMemo(() => new Tuner({ tuning, mode, tolerance: 4 }), [tuningId, mode]);
  const [r, setR] = useState<TunerReading | null>(null);
  const [lastNote, setLastNote] = useState<TunerReading | null>(null);
  useLiveFrames({ window: 4096, minHz: 60, maxHz: 1400, a4 }, (f) => {
    const x = tuner.update(f);
    setR(x);
    if (x.note) setLastNote(x);
  });
  useEffect(() => () => getEngine().stopAll(), []);
  const shown = r && r.cents !== null ? r : null;
  const good = shown?.status === 'inTune';
  const labels = stringLabels(tuning);
  return (
    <View>
      <View style={{ alignItems: 'center', marginTop: 22 }}>
        <Txt v="label" testID="tuner-status" color={good ? C.good : C.textMute}>{r?.message ?? 'Starting…'}</Txt>
        <Txt v="display" testID="tuner-note" style={{ fontSize: 96, lineHeight: 100, marginTop: 6 }} color={shown ? (good ? C.good : C.text) : C.textMute}>{shown?.note?.replace(/\d/, '') ?? '–'}</Txt>
        <Txt v="num" testID="tuner-cents" color={C.textDim}>{shown ? `${shown.cents! > 0 ? '+' : ''}${Math.round(shown.cents!)}¢  ·  ${shown.freq ? shown.freq.toFixed(1) : ''} Hz` : lastNote ? 'last: ' + lastNote.note : ' '}</Txt>
      </View>
      <View style={{ marginTop: 22 }}><CentsNeedle cents={shown ? shown.cents : null} tol={4} color={C.good} /></View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt v="small">♭ flat</Txt><Txt v="small">sharp ♯</Txt></View>
      <View style={{ marginTop: 14 }}><LevelMeter level={Math.min(1, (r?.level ?? 0) * 6)} color={color} /></View>
      {mode === 'string' && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 26 }}>
          {labels.map((l, i) => {
            const on = shown?.string === i;
            return (
              <Pressable key={i} testID={`string-${i}`} accessibilityRole="button" accessibilityLabel={`Play string ${i + 1}, ${l}`}
                onPress={async () => { const e = getEngine(); await e.prepare(); e.play([{ t: 0, dur: 2.2, voice: 'pluck', midi: tuning.strings[i], gain: 0.7 }], 30); }}
                style={{ width: 48, height: 64, borderRadius: 24, borderWidth: 1.5, borderColor: on ? (good ? C.good : color) : C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? color + '22' : 'transparent' }}>
                <Txt v="h2" color={on ? C.text : C.textDim}>{l}</Txt>
                <Txt v="label" style={{ fontSize: 8.5 }}>{6 - i}</Txt>
              </Pressable>
            );
          })}
        </View>
      )}
      {mode === 'string' && <Txt v="small" style={{ marginTop: 10, textAlign: 'center' }}>Tap a string to hear its reference pitch (about {midiToFreq(tuning.strings[0], a4).toFixed(0)} Hz for the lowest).</Txt>}
    </View>
  );
}

export default function TunerScreen() {
  const app = useApp();
  const [tuningId, setTuning] = useState('standard');
  const [mode, setMode] = useState<'string' | 'chromatic'>('string');
  const ref = useRef(0); ref.current++;
  return (
    <ToolScreen title="GUITAR TUNER" color={color}>
      <Txt v="display" style={{ marginTop: 6 }}>Tuner</Txt>
      <ChipRow color={color} value={mode} onChange={setMode} testPrefix="mode" items={[{ v: 'string', label: 'Strings' }, { v: 'chromatic', label: 'Chromatic' }]} />
      {mode === 'string' && <ChipRow color={color} value={tuningId} onChange={setTuning} testPrefix="tuning" items={TUNINGS.map((t) => ({ v: t.id, label: t.name }))} />}
      <MicGate color={color} why="Pluck one string at a time and let it ring. Pitch is measured from the microphone; nothing is recorded or sent anywhere.">
        <Live tuningId={tuningId} mode={mode} a4={app.settings.a4} />
      </MicGate>
    </ToolScreen>
  );
}
