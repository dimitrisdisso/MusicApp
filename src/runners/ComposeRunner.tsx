import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable, ScrollView, TextInput } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn, Chip, Hair, tick } from '@/ui/kit';
import { C, R, F, scoreColor } from '@/ui/theme';
import { getEngine } from '@/audio/engine';
import type { ComposeSession, ProgressionCompose, MelodyCompose, LyricsCompose, StructureCompose, MelodyInput } from '@/exercises/types';
import { evaluateRules, progressionPlayback, melodyPlayback, chordLabel, chordDegrees, melodyMidi } from '@/exercises/composeLogic';
import { chordEvents } from '@/exercises/cues';
import { countLineSyllables, lastWord, rhymes } from '@/music/lyrics';
import { noteName, keyScale, keyName, chordFromNumeral } from '@/music/theory';
import { RunnerProps, now } from './common';
import { useApp } from '@/state/app';
import { publish } from '@/audio/testHooks';

type Input = string[][] | MelodyInput | string[];

export function ComposeRunner({ ex, session, color, onDone }: RunnerProps<ComposeSession>) {
  const spec = session.spec;
  const app = useApp();
  const t0 = useRef(now());
  const [state, setState] = useState<any>(() => init(spec));
  const [result, setResult] = useState<ReturnType<typeof evaluateRules> | null>(null);
  const [checks, setChecks] = useState(0);
  const [saved, setSaved] = useState(false);
  useEffect(() => () => getEngine().stopAll(), []);
  publish('compose', { tool: spec.tool });

  const input = (): any => {
    switch (spec.tool) {
      case 'progression': return state.slots;
      case 'melody': return { notes: state.notes, chordsDegrees: spec.chords.map((c) => chordDegrees(spec.key, c)), stepsPerBar: spec.stepsPerBar } as MelodyInput;
      case 'lyrics': return state.lines;
      case 'structure': return (state.slots as (string | null)[]).filter(Boolean);
    }
  };

  const play = () => {
    const e = getEngine();
    e.stopAll();
    if (spec.tool === 'progression') e.play(progressionPlayback(spec, state.slots), 60);
    else if (spec.tool === 'melody') e.play(melodyPlayback(spec, state.notes), 60);
    else if (spec.tool === 'structure') return;
  };

  const check = () => { setResult(evaluateRules(spec.rules as any[], input())); setChecks((c) => c + 1); };
  const finish = () => {
    const r = result ?? evaluateRules(spec.rules as any[], input());
    const missed = r.results.filter((x) => !x.ok).map((x) => `Not met: ${x.text}`);
    onDone({ score: r.score, durationSec: (now() - t0.current) / 1000, notes: missed.length ? missed : ['Every goal met — nicely written.'], detail: { checks, tool: spec.tool } });
  };
  const save = async () => {
    if (!app.repo) return;
    const data = spec.tool === 'progression' ? { key: keyName(spec.key), sections: spec.sections.map((s, i) => ({ name: s.name, chords: state.slots[i].map((n: string | null) => (n ? chordLabel(spec.key, n) : '—')), numerals: state.slots[i] })) }
      : spec.tool === 'melody' ? { key: keyName(spec.key), chords: spec.chords, notes: state.notes }
      : spec.tool === 'lyrics' ? { theme: spec.theme, lines: state.lines }
      : { sections: input() };
    await app.repo.addSong({ title: ex.title, kind: spec.tool, data, createdAt: Date.now() });
    setSaved(true);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <View style={{ padding: 14, borderRadius: R.md, backgroundColor: C.surface, borderLeftWidth: 3, borderLeftColor: color }}>
          <Txt v="label" color={color}>Brief</Txt>
          <Txt v="body" color={C.text} style={{ marginTop: 6 }} testID="brief">{session.brief}</Txt>
        </View>
        <View style={{ height: 18 }} />
        {spec.tool === 'progression' && <ProgressionTool spec={spec} state={state} setState={(s) => { setState(s); setResult(null); }} color={color} />}
        {spec.tool === 'melody' && <MelodyTool spec={spec} state={state} setState={(s) => { setState(s); setResult(null); }} color={color} />}
        {spec.tool === 'lyrics' && <LyricsTool spec={spec} state={state} setState={(s) => { setState(s); setResult(null); }} color={color} />}
        {spec.tool === 'structure' && <StructureTool spec={spec} state={state} setState={(s) => { setState(s); setResult(null); }} color={color} />}

        {result && (
          <View style={{ marginTop: 22 }} testID="rules">
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Txt v="label">Goals</Txt>
              <Txt v="num" color={scoreColor(result.score)} testID="rulescore">{result.score}%</Txt>
            </View>
            <Hair style={{ marginVertical: 8 }} />
            {result.results.map((r) => (
              <View key={r.id} style={{ flexDirection: 'row', paddingVertical: 6, gap: 10 }}>
                <Txt v="body" color={r.ok ? C.good : C.bad} style={{ width: 16 }}>{r.ok ? '✓' : '✗'}</Txt>
                <Txt v="body" color={r.ok ? C.textDim : C.text} style={{ flex: 1 }}>{r.text}</Txt>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {spec.tool !== 'lyrics' && spec.tool !== 'structure' && <Btn label="▶  Play" kind="secondary" style={{ flex: 1 }} onPress={play} testID="play" />}
          <Btn label="Check" kind={result ? 'secondary' : 'accent'} color={color} style={{ flex: 1 }} onPress={check} testID="check" />
          <Btn label={saved ? 'Saved ✓' : 'Save'} kind="secondary" style={{ flex: 1 }} onPress={save} disabled={saved} testID="save" />
        </View>
        {result && <Btn label={result.score >= 100 ? 'Finish — all goals met' : 'Finish with this version'} kind="accent" color={color} onPress={finish} testID="finish" />}
      </View>
    </View>
  );
}

function init(spec: ComposeSession['spec']) {
  switch (spec.tool) {
    case 'progression': return { slots: spec.sections.map((s) => Array.from({ length: s.slots }, (_, i) => s.fixed?.[i] ?? null)), sel: { s: 0, i: 0 } };
    case 'melody': return { notes: Array(spec.chords.length * spec.stepsPerBar).fill(null) as (number | null)[] };
    case 'lyrics': return { lines: Array(spec.lines).fill('') as string[] };
    case 'structure': return { slots: Array(spec.slots).fill(null) as (string | null)[] };
  }
}

// ------------------------------------------------------------------ progression
function ProgressionTool({ spec, state, setState, color }: { spec: ProgressionCompose; state: any; setState: (s: any) => void; color: string }) {
  const { sel, slots } = state as { sel: { s: number; i: number }; slots: (string | null)[][] };
  const sec = spec.sections[sel.s];
  const set = (n: string) => {
    if (sec.fixed?.[sel.i]) return;
    const next = slots.map((r) => r.slice());
    next[sel.s][sel.i] = n;
    // advance to next free slot
    let s = sel.s, i = sel.i + 1;
    if (i >= spec.sections[s].slots) { s = Math.min(spec.sections.length - 1, s + 1); i = s === sel.s ? i - 1 : 0; }
    getEngine().stopAll();
    getEngine().play(chordEvents(chordFromNumeral(spec.key, n), 0, 0.9, 52), 20);
    setState({ ...state, slots: next, sel: { s, i } });
  };
  return (
    <View>
      <Txt v="small" style={{ marginBottom: 10 }}>Key of {keyName(spec.key)} · {spec.bpm} BPM · one chord per bar</Txt>
      {spec.sections.map((sc, s) => (
        <View key={s} style={{ marginBottom: 16 }}>
          <Txt v="label" style={{ marginBottom: 8 }}>{sc.name}</Txt>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {slots[s].map((n, i) => {
              const active = sel.s === s && sel.i === i;
              const fixed = !!sc.fixed?.[i];
              return (
                <Pressable key={i} testID={`slot-${s}-${i}`} accessibilityRole="button" accessibilityLabel={`${sc.name} bar ${i + 1}: ${n ?? 'empty'}`} onPress={() => { tick(); setState({ ...state, sel: { s, i } }); }}
                  style={{ flex: 1, height: 72, borderRadius: R.md, borderWidth: active ? 1.5 : 1, borderColor: active ? color : C.line, backgroundColor: fixed ? C.surface3 : C.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt v="title" style={{ fontSize: 22 }}>{n ?? '·'}</Txt>
                  <Txt v="label" style={{ marginTop: 2, letterSpacing: 0.5 }}>{n ? chordLabel(spec.key, n) : `bar ${i + 1}`}</Txt>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      <Txt v="label" style={{ marginTop: 4, marginBottom: 8 }}>Chords for {sec.name}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {sec.palette.map((n) => (
          <Pressable key={n} testID={`chord-${n}`} accessibilityRole="button" accessibilityLabel={`${n} ${chordLabel(spec.key, n)}`} onPress={() => set(n)}
            style={{ width: '23%', minWidth: 70, paddingVertical: 12, borderRadius: R.md, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.line, alignItems: 'center' }}>
            <Txt v="h2" style={{ fontSize: 17 }}>{n}</Txt>
            <Txt v="label" style={{ marginTop: 2, letterSpacing: 0.4 }}>{chordLabel(spec.key, n)}</Txt>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Clear bar" onPress={() => { const next = slots.map((r) => r.slice()); if (!sec.fixed?.[sel.i]) next[sel.s][sel.i] = null; setState({ ...state, slots: next }); }}
          style={{ width: '23%', minWidth: 70, paddingVertical: 12, borderRadius: R.md, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="small">Clear</Txt>
        </Pressable>
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ melody piano-roll
function MelodyTool({ spec, state, setState, color }: { spec: MelodyCompose; state: any; setState: (s: any) => void; color: string }) {
  const notes = state.notes as (number | null)[];
  const cols = notes.length;
  const sc = keyScale(spec.key);
  const names = [...sc.map(noteName), noteName(sc[0])];
  const [w, setW] = useState(320);
  const labelW = 34;
  const cell = Math.floor((w - labelW) / cols);
  const toggle = (c: number, row: number) => {
    tick();
    const next = notes.slice();
    next[c] = next[c] === row ? null : row;
    setState({ ...state, notes: next });
    if (next[c] !== null) getEngine().play([{ t: 0, dur: 0.35, voice: 'tone', midi: melodyMidi(spec, row, 5), gain: 0.55 }], 20);
  };
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Txt v="small" style={{ marginBottom: 10 }}>Key of {keyName(spec.key)} · {spec.bpm} BPM · chords {spec.chords.join(' – ')}</Txt>
      <View style={{ flexDirection: 'row', marginLeft: labelW, marginBottom: 4 }}>
        {spec.chords.map((c, b) => (
          <View key={b} style={{ width: cell * spec.stepsPerBar, paddingLeft: 3 }}>
            <Txt v="label" style={{ letterSpacing: 0.4 }}>{chordLabel(spec.key, c)}</Txt>
          </View>
        ))}
      </View>
      {Array.from({ length: 8 }, (_, k) => 7 - k).map((row) => (
        <View key={row} style={{ flexDirection: 'row', height: 30, alignItems: 'center' }}>
          <View style={{ width: labelW }}><Txt v="label" style={{ fontSize: 9.5, letterSpacing: 0 }}>{row + 1}·{names[row]}</Txt></View>
          {notes.map((n, c) => {
            const on = n === row;
            const barStart = c % spec.stepsPerBar === 0;
            return (
              <Pressable key={c} testID={`cell-${c}-${row}`} accessibilityLabel={`step ${c + 1} degree ${row + 1}`} onPress={() => toggle(c, row)}
                style={{ width: cell, height: 28, borderLeftWidth: barStart ? 2 : 0.5, borderLeftColor: barStart ? C.line : C.lineSoft, borderBottomWidth: 0.5, borderBottomColor: C.lineSoft, backgroundColor: row === 0 || row === 7 ? C.surface : 'transparent', padding: 1.5 }}>
                {on && <View style={{ flex: 1, borderRadius: 3, backgroundColor: color }} />}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------ lyrics
function LyricsTool({ spec, state, setState, color }: { spec: LyricsCompose; state: any; setState: (s: any) => void; color: string }) {
  const lines = state.lines as string[];
  const ends = lines.map(lastWord);
  return (
    <View>
      <Txt v="italic" style={{ marginBottom: 14 }}>“{spec.theme}”</Txt>
      {lines.map((l, i) => {
        const n = countLineSyllables(l);
        const target = spec.syllables[i];
        const good = n > 0 && Math.abs(n - target) <= 1;
        const letter = spec.scheme[i];
        const partner = spec.scheme.split('').findIndex((x, j) => j !== i && x === letter);
        const rh = partner >= 0 && ends[i] && ends[partner] ? rhymes(ends[i], ends[partner]) : null;
        return (
          <View key={i} style={{ marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                <Txt v="label" style={{ letterSpacing: 0 }}>{letter}</Txt>
              </View>
              <TextInput
                testID={`line-${i}`}
                accessibilityLabel={`Lyric line ${i + 1}`}
                value={l}
                onChangeText={(t) => { const next = lines.slice(); next[i] = t; setState({ ...state, lines: next }); }}
                placeholder={`Line ${i + 1}`}
                placeholderTextColor={C.textMute}
                style={{ flex: 1, color: C.text, fontFamily: F.sans, fontSize: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}
              />
              <View style={{ width: 52, alignItems: 'flex-end' }}>
                <Txt v="num" color={n === 0 ? C.textMute : good ? C.good : C.warn}>{n}/{target}</Txt>
              </View>
            </View>
            {rh !== null && <Txt v="small" color={rh ? C.good : C.textMute} style={{ marginLeft: 38, marginTop: 4 }}>{rh ? `“${ends[i]}” rhymes with “${ends[partner]}” ✓` : `needs to rhyme with line ${partner + 1}`}</Txt>}
          </View>
        );
      })}
      <Txt v="small" style={{ marginTop: 6 }}>Syllables are estimated; ±1 is fine. Scheme {spec.scheme}: matching letters must rhyme.</Txt>
    </View>
  );
}

// ------------------------------------------------------------------ structure
function StructureTool({ spec, state, setState, color }: { spec: StructureCompose; state: any; setState: (s: any) => void; color: string }) {
  const slots = state.slots as (string | null)[];
  const filled = slots.filter(Boolean) as string[];
  const bars = filled.reduce((a, s) => a + spec.barsOf[s], 0);
  const sec = Math.round((bars * 4 * 60) / spec.bpm);
  const over = spec.budgetSec ? sec > spec.budgetSec : false;
  const add = (s: string) => { const i = slots.findIndex((x) => !x); if (i < 0) return; tick(); const n = slots.slice(); n[i] = s; setState({ ...state, slots: n }); };
  const remove = (i: number) => { const n = slots.slice(); n[i] = null; const packed = [...n.filter(Boolean), ...n.filter((x) => !x)]; setState({ ...state, slots: packed }); };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}>
        <Txt v="label">Timeline</Txt>
        <Txt v="num" color={over ? C.bad : C.text} testID="length">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}{spec.budgetSec ? ` / ${Math.floor(spec.budgetSec / 60)}:${String(spec.budgetSec % 60).padStart(2, '0')}` : ''}</Txt>
      </View>
      <View style={{ gap: 6 }}>
        {slots.map((s, i) => (
          <Pressable key={i} testID={`tl-${i}`} accessibilityRole="button" accessibilityLabel={s ? `Remove ${s}` : `Empty slot ${i + 1}`} onPress={() => s && remove(i)}
            style={{ height: 40, borderRadius: R.sm, borderWidth: 1, borderColor: s ? color + '88' : C.lineSoft, borderStyle: s ? 'solid' : 'dashed', backgroundColor: s ? color + '14' : 'transparent', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, justifyContent: 'space-between' }}>
            <Txt v="h2" color={s ? C.text : C.textMute} style={{ fontSize: 14 }}>{s ?? `${i + 1}`}</Txt>
            {s ? <Txt v="label">{spec.barsOf[s]} bars · tap to remove</Txt> : null}
          </Pressable>
        ))}
      </View>
      <Txt v="label" style={{ marginTop: 18, marginBottom: 8 }}>Sections</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {spec.pool.map((p) => <Chip key={p} label={`${p} · ${spec.barsOf[p]}`} color={C.text} onPress={() => add(p)} testID={`sec-${p}`} />)}
      </View>
    </View>
  );
}
void useMemo;
