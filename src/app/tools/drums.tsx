import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn } from '@/ui/kit';
import { C, DISC_COLOR } from '@/ui/theme';
import { ToolScreen, ChipRow, Stepper } from '@/tools/ui';
import { getEngine } from '@/audio/engine';
import { Sequencer } from '@/audio/sequencer';
import { DRUM_PRESETS, LANES, LANE_NAMES, clonePattern, toggleCell, reshape, drumBar, DrumPattern } from '@/music/drums';
import type { DrumVoice } from '@/audio/types';

const color = DISC_COLOR.rhythm;

export default function DrumMachine() {
  const [pat, setPat] = useState<DrumPattern>(clonePattern(DRUM_PRESETS[0]));
  const [bpm, setBpm] = useState(DRUM_PRESETS[0].defaultBpm);
  const [mute, setMute] = useState<Partial<Record<DrumVoice, boolean>>>({});
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const st = useRef({ pat, bpm, mute }); st.current = { pat, bpm, mute };
  const seq = useRef<Sequencer | null>(null);

  const stop = () => { seq.current?.stop(); seq.current = null; setPlaying(false); setStep(null); };
  const start = async () => {
    const eng = getEngine(); await eng.prepare();
    seq.current = new Sequencer(eng, () => drumBar(st.current.pat, st.current.bpm, { mute: st.current.mute }), { onMark: (d) => setStep(d.step) });
    seq.current.start(); setPlaying(true);
  };
  useEffect(() => () => { seq.current?.stop(); }, []);
  const load = (id: string) => { const p = DRUM_PRESETS.find((x) => x.id === id)!; setPat(clonePattern(p)); setBpm(p.defaultBpm); };
  const used = LANES.filter((l) => pat.lanes[l]?.some((v) => v > 0) || ['kick', 'snare', 'hat', 'clap'].includes(l));

  return (
    <ToolScreen title="DRUM MACHINE" color={color}>
      <Txt v="display" style={{ marginTop: 6 }}>Drum machine</Txt>
      <ChipRow color={color} label="Pattern" value={DRUM_PRESETS.find((p) => p.name === pat.name)?.id ?? ''} testPrefix="preset" onChange={load} items={DRUM_PRESETS.map((p) => ({ v: p.id, label: p.name }))} />
      <Stepper label="Tempo" unit="BPM" value={bpm} min={40} max={220} big={10} color={color} testID="drum-bpm" onChange={setBpm} />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
        <Btn testID="drum-toggle" style={{ flex: 1 }} kind="accent" color={color} label={playing ? 'Stop' : 'Play'} onPress={playing ? stop : start} />
        <Btn testID="swing" style={{ flex: 1 }} kind="secondary" label={`Swing ${Math.round(pat.swing * 100)}%`} onPress={() => setPat({ ...pat, swing: pat.swing >= 0.5 ? 0 : Math.round((pat.swing + 0.1) * 10) / 10 })} />
        <Btn testID="clear" style={{ flex: 1 }} kind="ghost" label="Clear" onPress={() => setPat({ ...pat, lanes: {} })} />
      </View>
      <ChipRow color={color} label="Grid" value={`${pat.perBeat}x${pat.beats}`} testPrefix="grid" onChange={(k) => { const [a, b] = k.split('x').map(Number); setPat(reshape(pat, a, b)); }}
        items={[{ v: '4x4', label: '16ths · 4/4' }, { v: '2x4', label: '8ths · 4/4' }, { v: '3x4', label: 'Triplets · 4/4' }, { v: '2x3', label: '8ths · 3/4' }, { v: '3x3', label: 'Triplets · 3/4' }]} />
      <View style={{ marginTop: 18 }}>
        {used.map((lane) => (
          <View key={lane} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
            <Pressable testID={`mute-${lane}`} accessibilityRole="button" accessibilityLabel={`Mute ${LANE_NAMES[lane]}`} onPress={() => setMute({ ...mute, [lane]: !mute[lane] })} style={{ width: 62 }}>
              <Txt v="label" color={mute[lane] ? C.textMute : C.textDim} style={{ fontSize: 9, textDecorationLine: mute[lane] ? 'line-through' : 'none' }}>{LANE_NAMES[lane]}</Txt>
            </Pressable>
            <View style={{ flex: 1, flexDirection: 'row', gap: 2 }}>
              {Array.from({ length: pat.steps }, (_, i) => {
                const v = pat.lanes[lane]?.[i] ?? 0;
                const beatStart = i % pat.perBeat === 0;
                return (
                  <Pressable key={i} testID={`cell-${lane}-${i}`} accessibilityLabel={`${LANE_NAMES[lane]} step ${i + 1}`} onPress={() => setPat(toggleCell(pat, lane, i))}
                    style={{ flex: 1, height: 30, borderRadius: 4, marginLeft: beatStart && i > 0 ? 4 : 0, backgroundColor: v === 1 ? color : v === 0.5 ? color + '66' : C.surface2, borderWidth: step === i ? 1.5 : 0, borderColor: C.text }} />
                );
              })}
            </View>
          </View>
        ))}
      </View>
      <Txt v="small" style={{ marginTop: 8 }}>Tap a cell: full → ghost → off. Tap a lane name to mute it.</Txt>
    </ToolScreen>
  );
}
