import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn } from '@/ui/kit';
import { C, DISC_COLOR } from '@/ui/theme';
import { ToolScreen, ChipRow, Stepper, NOTE_NAMES } from '@/tools/ui';
import { ScoreView } from '@/tools/ScoreView';
import { getEngine } from '@/audio/engine';
import { SCORES, scaleScore } from '@/music/scores';
import { Score, noteTimes, scoreSeconds } from '@/music/notation';
import { SCALES } from '@/music/theory';

const color = DISC_COLOR.guitar;

export default function Notation() {
  const [src, setSrc] = useState<string>(SCORES[0].id);
  const [scaleRoot, setScaleRoot] = useState(0);
  const [scaleKey, setScaleKey] = useState('major');
  const [bpm, setBpm] = useState<number | null>(null);
  const [view, setView] = useState<'both' | 'staff' | 'tab'>('both');
  const [cur, setCur] = useState<number | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const timers = useRef<any[]>([]);
  const base: Score = useMemo(() => (src === 'scale' ? scaleScore(scaleRoot, scaleKey) : SCORES.find((s) => s.id === src)!), [src, scaleRoot, scaleKey]);
  const score: Score = useMemo(() => ({ ...base, bpm: bpm ?? base.bpm }), [base, bpm]);

  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; getEngine().stopAll(); setPlaying(false); setCur(null); };
  useEffect(() => stop, []);
  useEffect(() => { stop(); }, [src, scaleRoot, scaleKey]);

  const play = async () => {
    if (playing) return stop();
    const e = getEngine(); await e.prepare();
    const times = noteTimes(score);
    const evs = score.notes.flatMap((n, i) => (n.midi == null ? [] : [{ t: times[i], dur: Math.max(0.15, (n.beats * 60) / score.bpm * 0.95), voice: 'pluck' as const, midi: n.midi, gain: 0.6 }]));
    e.play(evs, 40);
    setPlaying(true);
    times.forEach((t, i) => timers.current.push(setTimeout(() => setCur(i), 40 + t * 1000)));
    timers.current.push(setTimeout(() => { setPlaying(false); setCur(null); }, 40 + scoreSeconds(score) * 1000 + 300));
  };
  const hear = async (i: number) => {
    setSel(i);
    const n = score.notes[i];
    if (n.midi == null) return;
    const e = getEngine(); await e.prepare(); e.play([{ t: 0, dur: 1, voice: 'pluck', midi: n.midi, gain: 0.6 }], 20);
  };

  return (
    <ToolScreen title="SHEET MUSIC & TAB" color={color}>
      <Txt v="display" style={{ marginTop: 6 }} testID="score-title">{score.title}</Txt>
      <Txt v="small">{score.subtitle || `${score.beatsPerBar}/4 · ${score.bpm} BPM`}</Txt>
      <View style={{ marginTop: 14 }}>
        <ScoreView score={score} color={color} current={cur} selected={sel} onNote={hear} showStaff={view !== 'tab'} showTab={view !== 'staff'} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
        <Btn testID="score-play" style={{ flex: 2 }} kind="accent" color={color} label={playing ? 'Stop' : 'Play'} onPress={play} />
      </View>
      <Stepper label="Tempo" value={score.bpm} onChange={setBpm} min={40} max={200} unit="BPM" color={color} testID="score-bpm" />
      <ChipRow color={color} label="View" value={view} onChange={setView} items={[{ v: 'both', label: 'Staff + tab' }, { v: 'staff', label: 'Staff' }, { v: 'tab', label: 'Tab' }]} />
      <ChipRow color={color} label="Piece" value={src} testPrefix="score" onChange={setSrc} items={[...SCORES.map((s) => ({ v: s.id, label: s.title })), { v: 'scale', label: 'Scale generator' }]} />
      {src === 'scale' && (
        <>
          <ChipRow color={color} label="Root" value={scaleRoot} onChange={setScaleRoot} items={NOTE_NAMES.map((n, i) => ({ v: i, label: n }))} />
          <ChipRow color={color} label="Scale" value={scaleKey} onChange={setScaleKey} items={['major', 'minor', 'majorPentatonic', 'minorPentatonic', 'blues', 'dorian', 'mixolydian'].map((k) => ({ v: k, label: SCALES[k].name }))} />
        </>
      )}
      <Txt v="small" style={{ marginTop: 8 }}>Tap any note to hear it. The highlighted note follows playback.</Txt>
    </ToolScreen>
  );
}
