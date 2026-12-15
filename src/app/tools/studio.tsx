import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable } from 'react-native';
import Svg, { Polyline, Line, Rect } from 'react-native-svg';
import { Txt } from '@/ui/Txt';
import { Btn, Hair, LevelMeter } from '@/ui/kit';
import { C, DISC_COLOR } from '@/ui/theme';
import { ToolScreen, ChipRow, MicGate, NOTE_NAMES } from '@/tools/ui';
import { getEngine } from '@/audio/engine';
import { Sequencer } from '@/audio/sequencer';
import { MicPipeline } from '@/dsp/pipeline';
import { TakeRecorder } from '@/audio/recorder';
import { floatToInt16, int16ToFloat, envelope } from '@/audio/wav';
import { analysePcm, summarise, contour, compareTakes, TakeSummary } from '@/dsp/offline';
import { buildBacking, BACKING_STYLES } from '@/music/backing';
import { metronomeBar, defaultConfig } from '@/music/metronome';
import { useApp } from '@/state/app';
import type { TakeMeta } from '@/db/types';
import { midiName } from '@/music/theory';

const color = DISC_COLOR.vocals;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Wave({ env, progress, w = 320, h = 56 }: { env: Float32Array; progress?: number; w?: number; h?: number }) {
  const bins = env.length / 2;
  return (
    <Svg width="100%" height={h} viewBox={`0 0 ${bins} ${h}`} preserveAspectRatio="none">
      {Array.from({ length: bins }, (_, i) => <Line key={i} x1={i + 0.5} x2={i + 0.5} y1={h / 2 - Math.max(0.5, env[i * 2 + 1] * h * 1.4 / 2)} y2={h / 2 - Math.min(-0.5, env[i * 2] * h * 1.4 / 2)} stroke={progress !== undefined && i / bins < progress ? color : C.textMute} strokeWidth={0.8} />)}
      {progress !== undefined && <Rect x={progress * bins} y={0} width={1} height={h} fill={C.text} />}
    </Svg>
  );
}

function Overlay({ a, b }: { a: number[]; b: number[] }) {
  const all = [...a, ...b].filter((x) => !Number.isNaN(x));
  if (!all.length) return null;
  const lo = Math.min(...all) - 1, hi = Math.max(...all) + 1;
  const pts = (c: number[]) => c.map((m, i) => (Number.isNaN(m) ? null : `${(i / (c.length - 1)) * 300},${100 - ((m - lo) / (hi - lo)) * 100}`)).filter(Boolean).join(' ');
  return <Svg width="100%" height={100} viewBox="0 0 300 100" preserveAspectRatio="none"><Polyline points={pts(a)} stroke={color} strokeWidth={1.6} fill="none" /><Polyline points={pts(b)} stroke={C.text} strokeWidth={1.6} fill="none" strokeDasharray="3 3" /></Svg>;
}

type Backing = { kind: 'none' } | { kind: 'click' } | { kind: 'style'; id: string };

function Recorder({ a4, backing, keyPc, onSaved, onCancel }: { a4: number; backing: Backing; keyPc: number; onSaved: (pcm: Float32Array, sr: number, label?: string) => void; onCancel: () => void }) {
  const [level, setLevel] = useState(0);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<{ rec: TakeRecorder; stop: () => Promise<void>; seq: Sequencer | null } | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const eng = getEngine(); await eng.prepare();
        const pipe = new MicPipeline({ minHz: 70, maxHz: 1400, a4 });
        pipe.onFrame = (f) => setLevel(f.rms);
        const handle = await eng.startMic(pipe);
        if (!alive) { await handle.stop(); return; }
        const rec = new TakeRecorder(pipe);
        // backing starts together with the take, through the same audio clock, so both share one timeline
        let seq: Sequencer | null = null;
        if (backing.kind === 'click') { const c = defaultConfig(); seq = new Sequencer(eng, () => metronomeBar(c)); }
        else if (backing.kind === 'style') { const b = buildBacking({ style: backing.id, keyPc }); seq = new Sequencer(eng, (i) => b.bar(i)); }
        rec.start();
        seq?.start();
        ref.current = { rec, stop: () => handle.stop(), seq };
      } catch (e: any) { setErr(String(e?.message ?? e)); }
    })();
    const id = setInterval(() => setSecs(ref.current?.rec.seconds ?? 0), 200);
    return () => { alive = false; clearInterval(id); ref.current?.seq?.stop(); ref.current?.stop().catch(() => {}); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const stop = async () => {
    const r = ref.current; if (!r) return;
    r.seq?.stop();
    const { pcm, sampleRate } = r.rec.stop();
    await r.stop(); ref.current = null;
    onSaved(pcm, sampleRate, backing.kind === 'none' ? undefined : backing.kind === 'click' ? 'Click' : `${BACKING_STYLES.find((s) => s.id === (backing as any).id)!.name} · ${NOTE_NAMES[keyPc]}`);
  };
  if (err) return <View><Txt v="body" color={C.bad}>{err}</Txt><Btn kind="secondary" label="Back" onPress={onCancel} /></View>;
  return (
    <View style={{ marginTop: 16, alignItems: 'center' }}>
      <Txt v="label" color={C.bad} testID="rec-state">● Recording</Txt>
      <Txt v="numLg" testID="rec-time">{fmt(secs)}</Txt>
      <View style={{ width: '100%', marginTop: 10 }}><LevelMeter level={Math.min(1, level * 6)} color={color} /></View>
      <Txt v="small" style={{ marginTop: 8 }}>{backing.kind === 'none' ? 'No backing — recording the microphone only.' : 'Backing is playing. Use headphones so it isn’t picked up by the mic.'}</Txt>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, width: '100%' }}>
        <Btn testID="rec-cancel" style={{ flex: 1 }} kind="ghost" label="Discard" onPress={onCancel} />
        <Btn testID="rec-stop" style={{ flex: 2 }} kind="accent" color={color} label="Stop & save" onPress={stop} />
      </View>
    </View>
  );
}

export default function Studio() {
  const app = useApp();
  const [recording, setRecording] = useState(false);
  const [backing, setBacking] = useState<Backing>({ kind: 'none' });
  const [keyPc, setKeyPc] = useState(0);
  const [takes, setTakes] = useState<TakeMeta[]>([]);
  const [envs, setEnvs] = useState<Record<number, Float32Array>>({});
  const [playing, setPlaying] = useState<number | null>(null);
  const [prog, setProg] = useState(0);
  const [pick, setPick] = useState<number[]>([]);
  const [cmp, setCmp] = useState<null | { a: TakeSummary; b: TakeSummary; ac: number[]; bc: number[]; verdict: string[]; ta: string; tb: string }>(null);
  const [info, setInfo] = useState<Record<number, TakeSummary>>({});
  const handle = useRef<{ stop: () => void } | null>(null);

  const load = async () => { const t = await app.repo?.takes(); setTakes(t ?? []); };
  useEffect(() => { load(); }, [app.repo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { handle.current?.stop(); }, []);

  const pcmOf = async (id: number) => { const p = await app.repo!.takePcm(id); return p ? int16ToFloat(p) : null; };
  useEffect(() => { // waveforms for the list
    (async () => { for (const t of takes) if (!envs[t.id!]) { const p = await pcmOf(t.id!); if (p) setEnvs((e) => ({ ...e, [t.id!]: envelope(p, 80) })); } })();
  }, [takes]); // eslint-disable-line react-hooks/exhaustive-deps

  const saved = async (pcm: Float32Array, sr: number, label?: string) => {
    setRecording(false);
    if (pcm.length < sr * 0.3) return;
    const n = takes.length + 1;
    await app.repo!.addTake({ title: `Take ${n}`, kind: 'voice', sampleRate: sr, durationSec: pcm.length / sr, createdAt: Date.now(), backing: label }, floatToInt16(pcm));
    await load();
  };
  const play = async (t: TakeMeta) => {
    handle.current?.stop();
    if (playing === t.id) { setPlaying(null); return; }
    const pcm = await pcmOf(t.id!); if (!pcm) return;
    const eng = getEngine(); await eng.prepare();
    const h = eng.playPcm(pcm, t.sampleRate);
    handle.current = h; setPlaying(t.id!);
    const t0 = performance.now();
    const iv = setInterval(() => setProg(Math.min(1, (performance.now() - t0) / 1000 / t.durationSec)), 100);
    h.ended.then(() => { clearInterval(iv); setPlaying((p) => (p === t.id ? null : p)); setProg(0); });
  };
  const analyse = async (t: TakeMeta) => {
    const pcm = await pcmOf(t.id!); if (!pcm) return;
    const a = analysePcm(pcm.subarray(0, Math.min(pcm.length, t.sampleRate * 90)), t.sampleRate);
    setInfo((i) => ({ ...i, [t.id!]: summarise(a) }));
  };
  const compare = async () => {
    const [ia, ib] = pick; const ta = takes.find((t) => t.id === ia)!, tb = takes.find((t) => t.id === ib)!;
    const [pa, pb] = [await pcmOf(ia), await pcmOf(ib)];
    if (!pa || !pb) return;
    const A = analysePcm(pa.subarray(0, ta.sampleRate * 60), ta.sampleRate), B = analysePcm(pb.subarray(0, tb.sampleRate * 60), tb.sampleRate);
    const sa = summarise(A), sb = summarise(B), ac = contour(A), bc = contour(B);
    setCmp({ a: sa, b: sb, ac, bc, verdict: compareTakes(sa, ac, sb, bc).verdict, ta: ta.title, tb: tb.title });
  };
  const togglePick = (id: number) => { setCmp(null); setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id])); };

  return (
    <ToolScreen title="RECORDING STUDIO" color={color}>
      <Txt v="display" style={{ marginTop: 6 }}>Studio</Txt>
      {recording ? <Recorder a4={app.settings.a4} backing={backing} keyPc={keyPc} onSaved={saved} onCancel={() => setRecording(false)} /> : (
        <>
          <Txt v="body" style={{ marginTop: 4 }}>Record your voice or guitar — optionally over a backing track — and keep takes on this device only.</Txt>
          <ChipRow color={color} label="Play along with" value={backing.kind === 'style' ? backing.id : backing.kind} testPrefix="bk" onChange={(v) => setBacking(v === 'none' ? { kind: 'none' } : v === 'click' ? { kind: 'click' } : { kind: 'style', id: String(v) })}
            items={[{ v: 'none', label: 'Nothing' }, { v: 'click', label: 'Click' }, ...BACKING_STYLES.slice(0, 6).map((s) => ({ v: s.id, label: s.name }))]} />
          {backing.kind === 'style' && <ChipRow color={color} label="Key" value={keyPc} testPrefix="bkey" onChange={setKeyPc} items={NOTE_NAMES.map((n, i) => ({ v: i, label: n }))} />}
          <MicGate color={color} why="Recordings stay on your device. Wear headphones when playing a backing track so it doesn’t leak into the microphone.">
            <Btn testID="rec-start" style={{ marginTop: 16 }} kind="accent" color={color} label="● Record" onPress={() => setRecording(true)} />
          </MicGate>
          <Txt v="label" style={{ marginTop: 26 }}>Takes · {takes.length}</Txt>
          {takes.length === 0 && <Txt v="small" style={{ marginTop: 6 }}>Nothing recorded yet.</Txt>}
          {takes.map((t) => {
            const s = info[t.id!];
            return (
              <View key={t.id} testID={`take-${t.id}`}>
                <Hair style={{ marginTop: 12 }} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10 }}>
                  <Txt v="h2">{t.title}</Txt><Txt v="num" color={C.textMute}>{fmt(t.durationSec)}</Txt>
                </View>
                <Txt v="small">{new Date(t.createdAt).toLocaleString()}{t.backing ? ` · over ${t.backing}` : ''}</Txt>
                {envs[t.id!] && <View style={{ marginTop: 8 }}><Wave env={envs[t.id!]} progress={playing === t.id ? prog : undefined} /></View>}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <Btn testID={`play-${t.id}`} small style={{ flex: 1 }} kind={playing === t.id ? 'accent' : 'secondary'} color={color} label={playing === t.id ? 'Stop' : 'Play'} onPress={() => play(t)} />
                  <Btn testID={`analyse-${t.id}`} small style={{ flex: 1 }} kind="secondary" label="Analyse" onPress={() => analyse(t)} />
                  <Btn testID={`pick-${t.id}`} small style={{ flex: 1 }} kind={pick.includes(t.id!) ? 'accent' : 'secondary'} color={color} label={pick.includes(t.id!) ? `Compare ${pick.indexOf(t.id!) === 0 ? 'A' : 'B'}` : 'Compare'} onPress={() => togglePick(t.id!)} />
                  <Pressable testID={`del-${t.id}`} accessibilityRole="button" accessibilityLabel="Delete take" onPress={async () => { await app.repo!.deleteTake(t.id!); setPick((p) => p.filter((x) => x !== t.id)); load(); }} style={{ width: 44, alignItems: 'center', justifyContent: 'center' }}><Txt v="h2" color={C.bad}>✕</Txt></Pressable>
                </View>
                {s && (
                  <Txt v="small" testID={`info-${t.id}`} style={{ marginTop: 6 }}>
                    {s.lowest !== null ? `Notes ${midiName(s.lowest)}–${midiName(s.highest!)} · ` : 'No clear notes found · '}
                    {s.intonation !== null ? `intonation ±${s.intonation}¢ · steadiness ±${s.steadiness}¢ · ` : ''}pitched {Math.round(s.voicedRatio * 100)}% of the time
                  </Txt>
                )}
              </View>
            );
          })}
          {pick.length === 2 && <Btn testID="compare-run" style={{ marginTop: 16 }} kind="accent" color={color} label="Compare A and B" onPress={compare} />}
          {cmp && (
            <View testID="compare-result" style={{ marginTop: 14 }}>
              <Overlay a={cmp.ac} b={cmp.bc} />
              <Txt v="small">Solid = {cmp.ta} (A) · dashed = {cmp.tb} (B)</Txt>
              {cmp.verdict.map((v, i) => <Txt key={i} v="body" style={{ marginTop: 6 }}>{v}</Txt>)}
            </View>
          )}
        </>
      )}
    </ToolScreen>
  );
}
