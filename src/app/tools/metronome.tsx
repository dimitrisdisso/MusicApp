import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn } from '@/ui/kit';
import { C, DISC_COLOR } from '@/ui/theme';
import { ToolScreen, ChipRow, Stepper } from '@/tools/ui';
import { getEngine } from '@/audio/engine';
import { Sequencer } from '@/audio/sequencer';
import { MetronomeConfig, defaultConfig, defaultAccents, metronomeBar, TIME_SIGNATURES, Accent, clampBpm } from '@/music/metronome';
import { TapTempo } from '@/dsp/tempo';

const color = DISC_COLOR.rhythm;
const NEXT: Record<Accent, Accent> = { accent: 'normal', normal: 'soft', soft: 'mute', mute: 'accent' };

export default function Metronome() {
  const [cfg, setCfg] = useState<MetronomeConfig>(defaultConfig());
  const cfgRef = useRef(cfg); cfgRef.current = cfg;
  const [playing, setPlaying] = useState(false);
  const [beat, setBeat] = useState<number | null>(null);
  const seq = useRef<Sequencer | null>(null);
  const tap = useRef(new TapTempo());
  const [taps, setTaps] = useState(0);

  const stop = () => { seq.current?.stop(); seq.current = null; setPlaying(false); setBeat(null); };
  const start = async () => {
    const eng = getEngine();
    await eng.prepare();
    seq.current = new Sequencer(eng, () => metronomeBar(cfgRef.current), { onMark: (d) => setBeat(d.beat) });
    seq.current.start();
    setPlaying(true);
  };
  useEffect(() => () => { seq.current?.stop(); }, []);

  const set = (p: Partial<MetronomeConfig>) => setCfg((c) => ({ ...c, ...p }));
  const sigKey = `${cfg.beats}/${cfg.unit}`;
  const onTap = () => {
    const r = tap.current.tap(performance.now());
    setTaps(r.taps);
    if (r.bpm) set({ bpm: clampBpm(r.bpm) });
  };
  const dots = useMemo(() => cfg.accents.slice(0, cfg.beats), [cfg.accents, cfg.beats]);

  return (
    <ToolScreen title="METRONOME" color={color}>
      <Txt v="display" style={{ marginTop: 6 }}>Metronome</Txt>
      <Stepper label="Tempo" unit="BPM" value={cfg.bpm} min={20} max={300} step={1} big={10} color={color} testID="bpm" onChange={(v) => set({ bpm: clampBpm(v) })} />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
        <Btn testID="metro-toggle" style={{ flex: 2 }} kind="accent" color={color} label={playing ? 'Stop' : 'Start'} onPress={playing ? stop : start} />
        <Btn testID="tap-tempo" style={{ flex: 1 }} kind="secondary" label={taps > 1 ? 'Tap' : 'Tap tempo'} onPress={onTap} />
      </View>
      <ChipRow color={color} label="Time signature" value={sigKey} testPrefix="sig" onChange={(k) => { const [b, u] = k.split('/').map(Number); set({ beats: b, unit: u as any, accents: defaultAccents(b, u) }); }}
        items={TIME_SIGNATURES.map((t) => ({ v: `${t.beats}/${t.unit}`, label: `${t.beats}/${t.unit}` }))} />
      <ChipRow color={color} label="Subdivision" value={cfg.subdiv} testPrefix="sub" onChange={(v) => set({ subdiv: v as any })} items={[{ v: 1, label: 'Beats' }, { v: 2, label: 'Eighths' }, { v: 3, label: 'Triplets' }, { v: 4, label: 'Sixteenths' }]} />
      <Txt v="label" style={{ marginTop: 18, marginBottom: 8 }}>Accent pattern · tap a beat to change it</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {dots.map((a, i) => {
          const h = a === 'accent' ? 54 : a === 'normal' ? 40 : a === 'soft' ? 28 : 14;
          const live = beat === i;
          return (
            <Pressable key={i} testID={`accent-${i}`} accessibilityRole="button" accessibilityLabel={`Beat ${i + 1}: ${a}`} onPress={() => set({ accents: cfg.accents.map((x, k) => (k === i ? NEXT[x] : x)) })}
              style={{ width: 38, height: 60, justifyContent: 'flex-end', alignItems: 'center' }}>
              <View style={{ width: 28, height: h, borderRadius: 6, backgroundColor: live ? C.text : a === 'mute' ? C.line : color, opacity: a === 'soft' ? 0.55 : 1 }} />
              <Txt v="label" style={{ fontSize: 9, marginTop: 3 }}>{i + 1}</Txt>
            </Pressable>
          );
        })}
      </View>
      <Txt v="small" testID="beat-readout" style={{ marginTop: 8 }}>{playing ? `Beat ${beat !== null ? beat + 1 : '–'}` : 'Stopped'} · {cfg.accents.slice(0, cfg.beats).filter((a) => a === 'accent').length} accent(s)</Txt>
    </ToolScreen>
  );
}
