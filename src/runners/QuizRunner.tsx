import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { Txt } from '@/ui/Txt';
import { Btn, Bar, tick } from '@/ui/kit';
import { VisualView } from '@/ui/viz';
import { C, R, F } from '@/ui/theme';
import { getEngine } from '@/audio/engine';
import type { QuizSession, QuizQuestion } from '@/exercises/types';
import { RunnerProps, now } from './common';
import { totalDuration } from '@/exercises/cues';
import { publish } from '@/audio/testHooks';

const L = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

export function PlayButton({ onPress, color, label = 'Play' }: { onPress: () => void; color: string; label?: string }) {
  return (
    <Pressable testID="replay" accessibilityRole="button" accessibilityLabel={label} onPress={() => { tick(); onPress(); }} style={{ alignSelf: 'center', alignItems: 'center' }}>
      <View style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 1.5, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={26} height={26} viewBox="0 0 26 26"><Path d="M7 4 L21 13 L7 22 Z" fill={color} /></Svg>
      </View>
      <Txt v="label" style={{ marginTop: 8 }}>{label}</Txt>
    </Pressable>
  );
}

export function QuizRunner({ session, color, onDone, ex }: RunnerProps<QuizSession>) {
  const [qi, setQi] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [seqIn, setSeqIn] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [correct, setCorrect] = useState(0);
  const [plays, setPlays] = useState(0);
  const t0 = useRef(now());
  const q: QuizQuestion = session.questions[qi];
  const total = session.questions.length;
  publish('quiz', q);

  const play = useCallback(() => {
    if (!q.audio?.length) return;
    const e = getEngine();
    e.stopAll();
    e.play(q.audio, 60);
    setPlays((p) => p + 1);
  }, [q]);

  useEffect(() => {
    setPicked(null); setSeqIn([]); setRevealed(false);
    const id = setTimeout(play, 350);
    return () => { clearTimeout(id); getEngine().stopAll(); };
  }, [qi]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = (c: number) => onDone({ score: Math.round((100 * c) / total), durationSec: (now() - t0.current) / 1000, detail: { correct: c, total } });
  const next = () => {
    if (qi + 1 >= total) finish(correct);
    else setQi(qi + 1);
  };
  const onPick = (i: number) => {
    if (revealed || q.kind !== 'choice') return;
    tick();
    setPicked(i);
    setRevealed(true);
    if (i === q.answer) setCorrect((c) => c + 1);
  };
  const checkSeq = () => {
    if (q.kind !== 'sequence') return;
    const ok = seqIn.length === q.answer.length && seqIn.every((x, i) => x === q.answer[i]);
    setRevealed(true);
    if (ok) setCorrect((c) => c + 1);
  };
  const seqOk = q.kind === 'sequence' && revealed && seqIn.every((x, i) => x === q.answer[i]) && seqIn.length === q.answer.length;
  const isRight = q.kind === 'choice' ? picked === q.answer : seqOk;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 }}>
        <View style={{ flex: 1 }}><Bar value={(qi + (revealed ? 1 : 0)) / total} color={color} /></View>
        <Txt v="num" style={{ color: C.textMute }} testID="progress">{qi + 1}/{total}</Txt>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        <Txt v="title" style={{ fontSize: 26, lineHeight: 31, marginBottom: 16 }} testID="prompt">{q.prompt}</Txt>
        {q.kind === 'choice' && q.visual ? <View style={{ marginBottom: 16 }}><VisualView v={q.visual} color={color} /></View> : null}
        {q.audio?.length ? <View style={{ marginBottom: 20 }}><PlayButton onPress={play} color={color} label={plays > 0 ? 'Replay' : 'Play'} /></View> : null}

        {q.kind === 'choice' ? (
          <View style={{ gap: 8 }}>
            {q.options.map((o, i) => {
              const isAns = revealed && i === q.answer;
              const isWrong = revealed && picked === i && i !== q.answer;
              return (
                <Pressable key={i} testID={`opt-${i}`} accessibilityRole="button" accessibilityLabel={o} onPress={() => onPick(i)}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 14, borderRadius: R.md, borderWidth: 1, borderColor: isAns ? C.good : isWrong ? C.bad : C.line, backgroundColor: isAns ? C.good + '1A' : isWrong ? C.bad + '1A' : C.surface }}>
                  <Txt v="label" style={{ width: 26, color: isAns ? C.good : isWrong ? C.bad : C.textMute }}>{L[i]}</Txt>
                  <Txt v="body" color={C.text} style={{ flex: 1, fontSize: o.includes('●') ? 16 : 16, fontFamily: o.includes('●') ? F.mono : F.sansMed, letterSpacing: o.includes('●') ? 1 : 0 }}>{o}</Txt>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View>
            <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', marginBottom: 18 }}>
              {q.answer.map((a, i) => {
                const val = seqIn[i];
                const bad = revealed && val !== a;
                return (
                  <View key={i} style={{ width: 46, height: 54, borderRadius: R.md, borderWidth: 1, borderColor: revealed ? (bad ? C.bad : C.good) : val !== undefined ? color : C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface }}>
                    <Txt v="title" style={{ fontSize: 24 }}>{val !== undefined ? q.options[val] : ''}</Txt>
                  </View>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {q.options.map((o, i) => (
                <Pressable key={i} testID={`seq-${i}`} accessibilityRole="button" accessibilityLabel={`note ${o}`} disabled={revealed} onPress={() => { tick(); setSeqIn((s) => (s.length < q.answer.length ? [...s, i] : s)); }}
                  style={{ width: 54, height: 54, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt v="h2" style={{ fontSize: 18 }}>{o}</Txt>
                </Pressable>
              ))}
            </View>
            {!revealed && (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
                <Btn label="Undo" kind="secondary" style={{ flex: 1 }} onPress={() => setSeqIn((s) => s.slice(0, -1))} disabled={!seqIn.length} />
                <Btn label="Check" kind="accent" color={color} style={{ flex: 2 }} onPress={checkSeq} disabled={seqIn.length < q.answer.length} testID="check" />
              </View>
            )}
          </View>
        )}

        {revealed && (
          <View style={{ marginTop: 16, padding: 14, borderRadius: R.md, backgroundColor: C.surface, borderLeftWidth: 3, borderLeftColor: isRight ? C.good : C.bad }}>
            <Txt v="h2" color={isRight ? C.good : C.bad} testID="verdict">{isRight ? 'Correct' : 'Not quite'}</Txt>
            {q.explain ? <Txt v="body" style={{ marginTop: 4 }}>{q.explain}</Txt> : null}
            {!isRight && q.kind === 'choice' ? <Txt v="body" style={{ marginTop: 4 }}>Answer: <Txt v="body" color={C.text}>{q.options[q.answer]}</Txt></Txt> : null}
          </View>
        )}
      </ScrollView>
      {revealed && <Btn label={qi + 1 >= total ? 'See results' : 'Next'} kind="accent" color={color} onPress={next} testID="next" />}
    </View>
  );
}
void Circle; void totalDuration;
