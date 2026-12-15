import React, { useEffect, useRef, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { Txt } from '@/ui/Txt';
import { Btn, Bar } from '@/ui/kit';
import { Piano } from '@/ui/viz';
import { C, R } from '@/ui/theme';
import { getEngine } from '@/audio/engine';
import type { BuildSession } from '@/exercises/types';
import { midiName } from '@/music/theory';
import { RunnerProps, now } from './common';
import { publish } from '@/audio/testHooks';

type Status = 'idle' | 'wrong' | 'right' | 'revealed';

export function BuildRunner({ session, color, onDone }: RunnerProps<BuildSession>) {
  const [ti, setTi] = useState(0);
  const [sel, setSel] = useState<number[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [tries, setTries] = useState(0);
  const [points, setPoints] = useState(0);
  const t0 = useRef(now());
  const task = session.tasks[ti];
  const total = session.tasks.length;
  publish('build', task);

  useEffect(() => { setSel([]); setStatus('idle'); setTries(0); }, [ti]);
  useEffect(() => () => getEngine().stopAll(), []);

  const pcs = (xs: number[]) => [...new Set(xs.map((m) => ((m % 12) + 12) % 12))].sort((a, b) => a - b);
  const toggle = (m: number) => {
    if (status === 'right' || status === 'revealed') return;
    setStatus('idle');
    setSel((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]));
  };
  const check = () => {
    const mine = pcs([...sel, ...(task.locked ?? [])]);
    const want = pcs(task.answerPcs);
    const ok = mine.length === want.length && mine.every((x, i) => x === want[i]);
    const n = tries + 1;
    setTries(n);
    if (ok) {
      setStatus('right');
      setPoints((p) => p + (n === 1 ? 1 : 0.5));
      getEngine().play(task.audio ?? [], 40);
    } else if (n >= 2) {
      setStatus('revealed');
      getEngine().play(task.audio ?? [], 40);
    } else setStatus('wrong');
  };
  const next = () => {
    if (ti + 1 >= total) onDone({ score: Math.round((100 * points) / total), durationSec: (now() - t0.current) / 1000, detail: { points, total } });
    else setTi(ti + 1);
  };
  const answerKeys: number[] = [];
  if (status === 'revealed') for (let m = task.from; m <= task.to; m++) if (pcs(task.answerPcs).includes(((m % 12) + 12) % 12) && !answerKeys.some((k) => k % 12 === m % 12)) answerKeys.push(m);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 }}>
        <View style={{ flex: 1 }}><Bar value={(ti + (status === 'right' || status === 'revealed' ? 1 : 0)) / total} color={color} /></View>
        <Txt v="num" style={{ color: C.textMute }}>{ti + 1}/{total}</Txt>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        <Txt v="title" style={{ fontSize: 26, lineHeight: 31 }} testID="prompt">{task.prompt}</Txt>
        {task.hint ? <Txt v="small" style={{ marginTop: 6 }}>{task.hint}</Txt> : null}
        <View style={{ marginTop: 22 }}>
          <Piano from={task.from} to={task.to} selected={status === 'revealed' ? answerKeys : sel} locked={task.locked} onPress={toggle} color={status === 'right' ? C.good : status === 'revealed' ? C.warn : color} labelAll={false} height={140} />
        </View>
        <Txt v="small" style={{ marginTop: 10, textAlign: 'center' }}>{sel.length || (task.locked?.length ?? 0) ? [...(task.locked ?? []), ...sel].sort((a, b) => a - b).map((m) => midiName(m, false)).join('  ·  ') : 'Tap keys to build'}</Txt>

        {status === 'wrong' && (
          <View style={{ marginTop: 16, padding: 14, borderRadius: R.md, backgroundColor: C.surface, borderLeftWidth: 3, borderLeftColor: C.warn }}>
            <Txt v="h2" color={C.warn} testID="verdict">Not quite — one more try</Txt>
            <Txt v="body" style={{ marginTop: 4 }}>{sel.length + (task.locked?.length ?? 0) < task.answerPcs.length ? 'You need more notes.' : sel.length + (task.locked?.length ?? 0) > task.answerPcs.length ? 'Too many notes.' : 'Right number of notes, but one is off.'} Half credit if you get it next time.</Txt>
          </View>
        )}
        {(status === 'right' || status === 'revealed') && (
          <View style={{ marginTop: 16, padding: 14, borderRadius: R.md, backgroundColor: C.surface, borderLeftWidth: 3, borderLeftColor: status === 'right' ? C.good : C.bad }}>
            <Txt v="h2" color={status === 'right' ? C.good : C.bad} testID="verdict">{status === 'right' ? 'Correct' : 'Here is the answer'}</Txt>
            {task.explain ? <Txt v="body" style={{ marginTop: 4 }}>{task.explain}</Txt> : null}
          </View>
        )}
      </ScrollView>
      {status === 'right' || status === 'revealed' ? (
        <Btn label={ti + 1 >= total ? 'See results' : 'Next'} kind="accent" color={color} onPress={next} testID="next" />
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn label="Clear" kind="secondary" style={{ flex: 1 }} onPress={() => { setSel([]); setStatus('idle'); }} disabled={!sel.length} />
          <Btn label="Check" kind="accent" color={color} style={{ flex: 2 }} onPress={check} disabled={!sel.length} testID="check" />
        </View>
      )}
    </View>
  );
}
