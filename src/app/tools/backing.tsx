import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn } from '@/ui/kit';
import { C, DISC_COLOR } from '@/ui/theme';
import { ToolScreen, ChipRow, Stepper, NOTE_NAMES } from '@/tools/ui';
import { getEngine } from '@/audio/engine';
import { Sequencer } from '@/audio/sequencer';
import { BACKING_STYLES, styleById, buildBacking, Backing } from '@/music/backing';

const color = DISC_COLOR.songwriting;

export default function BackingTracks() {
  const [style, setStyle] = useState('pop');
  const [variant, setVariant] = useState(0);
  const [key, setKey] = useState(0);
  const st = styleById(style);
  const [bpm, setBpm] = useState(st.bpm[1]);
  const [mix, setMix] = useState({ drums: 1, bass: 1, chords: 1 });
  const [playing, setPlaying] = useState(false);
  const [bar, setBar] = useState<number | null>(null);
  const backing = useRef<Backing>(buildBacking({ style, variant, keyPc: key, bpm }));
  const seq = useRef<Sequencer | null>(null);

  useEffect(() => { // rebuild harmony when style/variant/key change, keep playing seamlessly (takes effect next bar)
    backing.current = buildBacking({ style, variant, keyPc: key, bpm, mix });
  }, [style, variant, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { backing.current.setBpm(bpm); }, [bpm]);
  useEffect(() => { backing.current.setMix(mix); }, [mix]);
  useEffect(() => () => { seq.current?.stop(); }, []);

  const stop = () => { seq.current?.stop(); seq.current = null; setPlaying(false); setBar(null); };
  const start = async () => {
    const eng = getEngine(); await eng.prepare();
    seq.current = new Sequencer(eng, (i) => backing.current.bar(i), { onMark: (d) => { if (d.beat === 0) setBar(d.bar); } });
    seq.current.start(); setPlaying(true);
  };
  const pickStyle = (id: string) => { const s = styleById(id); setStyle(id); setVariant(0); setBpm(s.bpm[1]); };
  const chords = backing.current.chords;

  return (
    <ToolScreen title="BACKING TRACKS" color={color}>
      <Txt v="display" style={{ marginTop: 6 }}>Backing tracks</Txt>
      <Txt v="body" style={{ marginTop: 4 }}>{st.blurb} Generated live in any key — original, no samples.</Txt>
      <ChipRow color={color} label="Style" value={style} testPrefix="style" onChange={pickStyle} items={BACKING_STYLES.map((s) => ({ v: s.id, label: s.name }))} />
      <ChipRow color={color} label="Progression" value={variant} testPrefix="variant" onChange={setVariant} items={st.variants.map((v, i) => ({ v: i, label: v.name }))} />
      <ChipRow color={color} label="Key" value={key} testPrefix="key" onChange={setKey} items={NOTE_NAMES.map((n, i) => ({ v: i, label: n }))} />
      <Stepper label="Tempo" unit="BPM" value={bpm} min={Math.round(st.bpm[0] * 0.7)} max={Math.round(st.bpm[2] * 1.2)} big={10} color={color} testID="backing-bpm" onChange={setBpm} />
      <ChipRow color={color} label="Mix" value={''} onChange={() => {}} items={[]} />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: -4 }}>
        {(['drums', 'bass', 'chords'] as const).map((k) => (
          <Btn key={k} testID={`mix-${k}`} small style={{ flex: 1 }} kind={mix[k] ? 'accent' : 'secondary'} color={color} label={`${k[0].toUpperCase()}${k.slice(1)} ${mix[k] ? 'on' : 'off'}`} onPress={() => setMix({ ...mix, [k]: mix[k] ? 0 : 1 })} />
        ))}
      </View>
      <Btn testID="backing-toggle" style={{ marginTop: 16 }} kind="accent" color={color} label={playing ? 'Stop' : 'Play'} onPress={playing ? stop : start} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 18 }}>
        {chords.map((c, i) => (
          <View key={i} testID={`chord-bar-${i}`} style={{ minWidth: 62, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 8, alignItems: 'center', backgroundColor: bar === i ? color : C.surface2 }}>
            <Txt v="h2" color={bar === i ? C.ink : C.text}>{c.label}</Txt>
            <Txt v="label" color={bar === i ? C.ink : C.textMute} style={{ fontSize: 8.5 }}>{c.numeral}</Txt>
          </View>
        ))}
      </View>
      <Txt v="small" testID="backing-now" style={{ marginTop: 10 }}>{playing && bar !== null ? `Now: ${chords[bar]?.label}` : 'Stopped'}</Txt>
    </ToolScreen>
  );
}
