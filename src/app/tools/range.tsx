import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn, Hair } from '@/ui/kit';
import { PitchTrace } from '@/ui/viz';
import { C, DISC_COLOR } from '@/ui/theme';
import { ToolScreen, MicGate } from '@/tools/ui';
import { getEngine } from '@/audio/engine';
import { useMic, useTicker, sleep, now } from '@/runners/common';
import { useApp } from '@/state/app';
import { rangeEdges, comfortableRange, ProbeResult, voiceTypeHint, rangeLabel, RangeEdges } from '@/dsp/range';
import { scoreHold } from '@/dsp/analysis';
import { assessWindow } from '@/dsp/reliability';
import { midiName } from '@/music/theory';

const color = DISC_COLOR.vocals;
const LO = 36, HI = 90;
interface Rec { at: number; lowest: number; highest: number; comfLow: number | null; comfHigh: number | null }

function RangeBar({ edges, comf }: { edges: { low: number; high: number } | null; comf: { low: number; high: number } | null }) {
  const pct = (m: number) => `${((m - LO) / (HI - LO)) * 100}%` as const;
  return (
    <View testID="range-bar" style={{ height: 46, justifyContent: 'center', marginTop: 12 }}>
      <View style={{ height: 6, backgroundColor: C.line, borderRadius: 3 }} />
      {edges && <View style={{ position: 'absolute', left: pct(edges.low), width: `${((edges.high - edges.low) / (HI - LO)) * 100}%`, height: 14, top: 16, borderRadius: 7, backgroundColor: color + '44' }} />}
      {comf && <View style={{ position: 'absolute', left: pct(comf.low), width: `${((comf.high - comf.low) / (HI - LO)) * 100}%`, height: 14, top: 16, borderRadius: 7, backgroundColor: color }} />}
      {[36, 48, 60, 72, 84].map((m) => <Txt key={m} v="label" style={{ position: 'absolute', left: pct(m), top: 36, fontSize: 8.5 }}>C{m / 12 - 1}</Txt>)}
    </View>
  );
}

function Assess({ a4, onDone }: { a4: number; onDone: (e: RangeEdges | null, probes: ProbeResult[]) => void }) {
  const { frames, started, error } = useMic({ minHz: 60, maxHz: 1100, a4 }, true);
  const tNow = useTicker(24);
  const [phase, setPhase] = useState<'edges' | 'probe'>('edges');
  const [edges, setEdges] = useState<RangeEdges | null>(null);
  const [note, setNote] = useState('');
  const start = useRef(now());
  const finished = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; getEngine().stopAll(); }, []);
  useEffect(() => { if (started) start.current = now(); }, [started]);

  const finishEdges = async () => {
    const e = rangeEdges(frames.current.filter((f) => f.t >= start.current), 600);
    if (!e || e.highest - e.lowest < 5) { onDone(null, []); return; }
    setEdges(e); setPhase('probe');
    const eng = getEngine();
    const probes: ProbeResult[] = [];
    for (let m = e.lowest; m <= e.highest && alive.current; m += 2) {
      setNote(midiName(m));
      eng.play([{ t: 0, dur: 0.9, voice: 'tone', midi: m, gain: 0.55 }], 40);
      await sleep(1500);
      const t0 = now();
      await sleep(1800);
      const fs = frames.current.filter((f) => f.t >= t0 + 400 && f.t <= t0 + 1800);
      const as = assessWindow(fs, { octaveAgnostic: true });
      if (!as.reliable) { probes.push({ midi: m, matched: false, meanCents: null, stdCents: null, reliable: false }); continue; }
      const h = scoreHold(fs, m, 45, true);
      probes.push({ midi: m, matched: Math.abs(h.meanCents) <= 45 && h.stdCents <= 35 && h.voiced >= 0.6, meanCents: h.meanCents, stdCents: h.stdCents, reliable: true });
    }
    if (alive.current && !finished.current) { finished.current = true; onDone(e, probes); }
  };
  const last = frames.current[frames.current.length - 1];
  const trace = frames.current.slice(-260).map((f) => ({ t: f.t, midi: f.midi }));
  if (error) return <Txt v="body" color={C.bad}>Microphone unavailable: {error}</Txt>;
  return (
    <View style={{ marginTop: 16 }}>
      {phase === 'edges' ? (
        <>
          <Txt v="label" testID="range-phase" color={color}>Step 1 · find your edges</Txt>
          <Txt v="body" style={{ marginTop: 6 }}>Slide down to the lowest note you can sing and hold it for a second or two, then glide up to your highest and hold that. Press Finish when you’re done.</Txt>
          <Txt v="display" testID="range-live" style={{ marginTop: 10, fontSize: 64, lineHeight: 68 }}>{last && tNow - last.t < 300 && last.midi !== null ? midiName(last.midi) : '–'}</Txt>
          <PitchTrace points={trace} now={tNow} windowMs={8000} target={() => null} color={color} centre={62} span={22} height={160} octaveAgnostic={false} />
          <Btn testID="range-finish" style={{ marginTop: 14 }} kind="accent" color={color} label="Finish" onPress={finishEdges} />
        </>
      ) : (
        <>
          <Txt v="label" testID="range-phase" color={color}>Step 2 · comfort check</Txt>
          <Txt v="body" style={{ marginTop: 6 }}>Listen to each note, then sing it back steadily. Only notes you hit cleanly count as comfortable.</Txt>
          <Txt v="display" style={{ marginTop: 10, fontSize: 72, lineHeight: 76 }}>{note}</Txt>
          <RangeBar edges={edges ? { low: edges.lowest, high: edges.highest } : null} comf={null} />
        </>
      )}
    </View>
  );
}

export default function RangeTool() {
  const app = useApp();
  const [running, setRunning] = useState(false);
  const [rec, setRec] = useState<Rec | null>(null);
  const [fail, setFail] = useState(false);
  const [history, setHistory] = useState<Rec[]>([]);
  const [saved, setSaved] = useState(false);
  useEffect(() => { app.repo?.getKv<Rec[]>('range.history').then((h) => setHistory(h ?? [])); }, [app.repo]);
  const done = async (e: RangeEdges | null, probes: ProbeResult[]) => {
    setRunning(false);
    if (!e) { setFail(true); return; }
    const comf = comfortableRange(probes);
    const r: Rec = { at: Date.now(), lowest: e.lowest, highest: e.highest, comfLow: comf?.low ?? null, comfHigh: comf?.high ?? null };
    setRec(r); setFail(false); setSaved(false);
    const next = [r, ...history].slice(0, 20);
    setHistory(next);
    await app.repo?.setKv('range.history', next);
  };
  return (
    <ToolScreen title="VOCAL RANGE" color={color}>
      <Txt v="display" style={{ marginTop: 6 }}>Range</Txt>
      {!running && (
        <>
          <Txt v="body" style={{ marginTop: 4 }}>Two numbers, not one: the lowest and highest notes you can <Txt v="body" color={C.text}>reach</Txt>, and the range you can sing <Txt v="body" color={C.text}>comfortably</Txt> in tune. Repeat it any time to see how it changes.</Txt>
          {fail && <Txt v="body" testID="range-fail" color={C.warn} style={{ marginTop: 12 }}>I couldn’t find two clear, held notes. Nothing was recorded — find a quiet spot and try again.</Txt>}
          {rec && (
            <View style={{ marginTop: 16 }}>
              <Hair />
              <Txt v="label" style={{ marginTop: 12 }}>Reachable</Txt>
              <Txt v="title" testID="range-extremes">{rangeLabel(rec.lowest, rec.highest)} <Txt v="small">· {rec.highest - rec.lowest} semitones</Txt></Txt>
              <Txt v="label" style={{ marginTop: 12 }}>Comfortable</Txt>
              <Txt v="title" testID="range-comfort" color={color}>{rec.comfLow !== null ? rangeLabel(rec.comfLow, rec.comfHigh!) : 'Not enough clean notes'}</Txt>
              <RangeBar edges={{ low: rec.lowest, high: rec.highest }} comf={rec.comfLow !== null ? { low: rec.comfLow, high: rec.comfHigh! } : null} />
              {rec.comfLow !== null && <Txt v="small" testID="range-hint">Your comfortable range sits like a {voiceTypeHint(rec.comfLow, rec.comfHigh!).name.toLowerCase()} — a rough hint only; voices vary.</Txt>}
              {rec.comfLow !== null && <Btn testID="range-save" style={{ marginTop: 12 }} kind="secondary" label={saved ? 'Saved for exercises ✓' : 'Use as my range for exercises'} onPress={async () => { await app.updateSettings({ voiceLow: rec.comfLow!, voiceHigh: rec.comfHigh! }); setSaved(true); }} />}
            </View>
          )}
          <MicGate color={color} why="I’ll listen while you glide to your lowest and highest notes, then check each step for comfort. Notes that can’t be read clearly are ignored.">
            <Btn testID="range-start" style={{ marginTop: 16 }} kind="accent" color={color} label={rec ? 'Measure again' : 'Start'} onPress={() => { setRunning(true); setFail(false); }} />
          </MicGate>
          {history.length > 1 && (
            <View style={{ marginTop: 22 }}>
              <Txt v="label" style={{ marginBottom: 6 }}>Previous assessments</Txt>
              {history.slice(1, 6).map((h) => (
                <View key={h.at}><Hair /><View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 }}>
                  <Txt v="small">{new Date(h.at).toLocaleDateString()}</Txt>
                  <Txt v="num">{rangeLabel(h.lowest, h.highest)}{h.comfLow !== null ? `  ·  ${rangeLabel(h.comfLow, h.comfHigh!)}` : ''}</Txt>
                </View></View>
              ))}
            </View>
          )}
        </>
      )}
      {running && <Assess a4={app.settings.a4} onDone={done} />}
    </ToolScreen>
  );
}
