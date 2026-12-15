import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn, Bar, Chip } from '@/ui/kit';
import { PitchTrace, CentsNeedle } from '@/ui/viz';
import { C, DISC_COLOR, scoreColor } from '@/ui/theme';
import { ToolScreen, ChipRow, Stepper, MicGate, NOTE_NAMES } from '@/tools/ui';
import { getEngine } from '@/audio/engine';
import { useMic, useTicker, sleep, now } from '@/runners/common';
import { useApp } from '@/state/app';
import { generateWarmup, repEvents, repWindows, WARMUP_KINDS, PATTERNS, WarmupKind, WarmupRep, totalSeconds, REP_GAP_SEC } from '@/music/warmup';
import { scoreHold, scoreGlide, centsOff } from '@/dsp/analysis';
import { assessWindow } from '@/dsp/reliability';
import { midiName } from '@/music/theory';

const color = DISC_COLOR.vocals;

interface RepResult { score: number | null; why?: string }

function Player({ reps, a4, onDone }: { reps: WarmupRep[]; a4: number; onDone: (r: RepResult[]) => void }) {
  const { frames, started, error } = useMic({ minHz: 70, maxHz: 900, a4 }, true);
  const tNow = useTicker(24);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<'model' | 'sing' | 'rest'>('model');
  const [results, setResults] = useState<RepResult[]>([]);
  const t0 = useRef(0);
  const alive = useRef(true);
  const rep = reps[Math.min(i, reps.length - 1)];
  useEffect(() => { alive.current = true; return () => { alive.current = false; getEngine().stopAll(); }; }, []);
  useEffect(() => {
    if (!started) return;
    (async () => {
      const out: RepResult[] = [];
      const eng = getEngine();
      for (let k = 0; k < reps.length && alive.current; k++) {
        const r = reps[k];
        setI(k); setPhase('model');
        eng.play(repEvents(r), 60);
        await sleep(r.phraseSec * 1000 + 500);
        if (!alive.current) return;
        setPhase('sing');
        t0.current = now();
        await sleep(r.phraseSec * 1000 + 250);
        const wins = repWindows(r);
        const notes: number[] = [];
        let unreliable = 0; let why = '';
        for (const w of wins) {
          const a = t0.current + w.t * 1000 + Math.min(350, w.dur * 300), b = t0.current + (w.t + w.dur) * 1000;
          const fs = frames.current.filter((f) => f.t >= a && f.t <= b);
          const as = assessWindow(fs, { octaveAgnostic: true, minFrames: Math.min(6, Math.max(3, Math.floor(fs.length * 0.5))) });
          if (!as.reliable) { unreliable++; why = as.message; continue; }
          const h = w.toMidi !== undefined ? scoreGlide(fs, (u) => w.midi + (w.toMidi! - w.midi) * u, Math.max(r.toleranceCents, 70), true) : scoreHold(fs, w.midi, r.toleranceCents, true);
          notes.push(h.score);
        }
        // a rep is only scored when most of its notes could be read reliably
        out.push(notes.length >= wins.length * 0.6 ? { score: Math.round(notes.reduce((x, y) => x + y, 0) / notes.length) } : { score: null, why: why || 'Not enough clear audio' });
        setResults([...out]);
        setPhase('rest');
        await sleep(REP_GAP_SEC * 500);
      }
      if (alive.current) onDone(out);
    })();
  }, [started]); // eslint-disable-line react-hooks/exhaustive-deps
  const wins = repWindows(rep);
  const target = (t: number): number | null => {
    if (phase !== 'sing') return null;
    const e = t - t0.current;
    const w = wins.find((x) => e >= x.t * 1000 && e < (x.t + x.dur) * 1000);
    if (!w) return null;
    return w.toMidi !== undefined ? w.midi + (w.toMidi - w.midi) * ((e - w.t * 1000) / (w.dur * 1000)) : w.midi;
  };
  const last = frames.current[frames.current.length - 1];
  const live = last && tNow - last.t < 300 ? last.midi : null;
  const tgt = target(tNow);
  const trace = frames.current.slice(-200).map((f) => ({ t: f.t, midi: f.midi }));
  if (error) return <Txt v="body" color={C.bad}>Microphone unavailable: {error}</Txt>;
  return (
    <View style={{ marginTop: 16 }}>
      <Bar value={(i + (phase === 'rest' ? 1 : 0)) / reps.length} color={color} />
      <Txt v="label" testID="wu-phase" color={phase === 'sing' ? color : C.textMute} style={{ marginTop: 14 }}>{phase === 'model' ? 'Listen' : phase === 'sing' ? 'Your turn — sing it back' : 'Breathe'} · {i + 1}/{reps.length}</Txt>
      <Txt v="display" style={{ marginTop: 4 }} testID="wu-name">{rep.name}</Txt>
      <Txt v="small">Sing “{rep.syllable}” · starts on {midiName(rep.keyMidi, false)} · {rep.bpm} BPM</Txt>
      <Txt v="body" style={{ marginTop: 6 }}>{rep.tip}</Txt>
      <View style={{ marginTop: 14 }}>
        <PitchTrace points={trace} now={tNow} windowMs={5000} target={target} tolCents={rep.toleranceCents} octaveAgnostic color={color} centre={rep.keyMidi + 6} span={9} height={150} />
        <View style={{ marginTop: 8 }}><CentsNeedle cents={live !== null && tgt !== null ? centsOff(live, tgt, true) : null} tol={Math.min(50, rep.toleranceCents)} color={color} /></View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
        {results.map((r, k) => <Chip key={k} label={r.score === null ? '–' : String(r.score)} color={r.score === null ? C.textMute : scoreColor(r.score)} filled={r.score !== null} />)}
      </View>
    </View>
  );
}

export default function Warmup() {
  const app = useApp();
  const [low, setLow] = useState(app.settings.voiceLow ?? 48);
  const [high, setHigh] = useState(app.settings.voiceHigh ?? 72);
  const [minutes, setMinutes] = useState(5);
  const [intensity, setIntensity] = useState<1 | 2 | 3>(2);
  const [kinds, setKinds] = useState<WarmupKind[]>(['hum', 'fiveNote', 'arpeggio', 'siren']);
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<RepResult[] | null>(null);
  const reps = useMemo(() => generateWarmup({ low, high, minutes, intensity, kinds }), [low, high, minutes, intensity, kinds]);
  const toggle = (k: WarmupKind) => setKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k]));
  const scored = summary?.filter((r) => r.score !== null) ?? [];
  return (
    <ToolScreen title="VOCAL WARM-UP" color={color}>
      <Txt v="display" style={{ marginTop: 6 }}>Warm-up</Txt>
      {!running && !summary && (
        <>
          <Stepper label="Lowest comfortable note" value={low} min={36} max={high - 9} color={color} testID="wu-low" big={3} onChange={setLow} />
          <Txt v="small" style={{ textAlign: 'center' }}>{midiName(low)}</Txt>
          <Stepper label="Highest comfortable note" value={high} min={low + 9} max={88} color={color} testID="wu-high" big={3} onChange={setHigh} />
          <Txt v="small" style={{ textAlign: 'center' }}>{midiName(high)}</Txt>
          <Stepper label="Duration" unit="min" value={minutes} min={2} max={20} big={5} color={color} testID="wu-min" onChange={setMinutes} />
          <ChipRow color={color} label="Intensity" value={intensity} testPrefix="wu-int" onChange={(v) => setIntensity(v as any)} items={[{ v: 1, label: 'Gentle' }, { v: 2, label: 'Normal' }, { v: 3, label: 'Brisk' }]} />
          <Txt v="label" style={{ marginTop: 16, marginBottom: 8 }}>Exercises</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {WARMUP_KINDS.map((k) => <Chip key={k} testID={`wu-kind-${k}`} label={PATTERNS[k].name} color={color} filled={kinds.includes(k)} onPress={() => toggle(k)} />)}
          </View>
          <Txt v="small" testID="wu-plan" style={{ marginTop: 14 }}>{reps.length ? `${reps.length} patterns · about ${Math.round(totalSeconds(reps) / 60)} min · ${NOTE_NAMES[reps[0].keyMidi % 12]} up through your range and back` : 'Widen your range or pick other exercises.'}</Txt>
          <MicGate color={color} why="The warm-up plays each pattern, then listens while you sing it back. Phrases the microphone can’t read clearly are marked “–” and never scored.">
            <Btn testID="wu-start" style={{ marginTop: 14 }} kind="accent" color={color} label="Start warm-up" disabled={!reps.length} onPress={() => setRunning(true)} />
          </MicGate>
        </>
      )}
      {running && <Player reps={reps} a4={app.settings.a4} onDone={(r) => { setRunning(false); setSummary(r); }} />}
      {summary && (
        <View style={{ marginTop: 16 }}>
          <Txt v="numLg" testID="wu-score" color={scored.length ? scoreColor(scored.reduce((a, r) => a + r.score!, 0) / scored.length) : C.textMute}>{scored.length ? Math.round(scored.reduce((a, r) => a + r.score!, 0) / scored.length) : '–'}</Txt>
          <Txt v="body" testID="wu-summary">{scored.length} of {summary.length} patterns could be scored.{summary.length - scored.length ? ` ${summary.length - scored.length} had too little clear audio and were left out rather than guessed.` : ''}</Txt>
          <Btn style={{ marginTop: 14 }} kind="secondary" label="Again" onPress={() => setSummary(null)} />
        </View>
      )}
    </ToolScreen>
  );
}
