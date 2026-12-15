import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Txt } from '@/ui/Txt';
import { TopBar, Btn, Chip, Hair } from '@/ui/kit';
import { C, S } from '@/ui/theme';
import { getEngine } from '@/audio/engine';
import { Frame } from '@/dsp/pipeline';
import { useMic } from '@/runners/common';

export function ToolScreen({ title, color, children, right }: { title: string; color: string; children: ReactNode; right?: ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'left', 'right', 'bottom']}>
      <View style={{ paddingHorizontal: S.pad }}><TopBar title={title} accent={color} right={right} /></View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: S.pad, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>{children}</ScrollView>
    </SafeAreaView>
  );
}

export function ChipRow<T extends string | number>({ items, value, onChange, color, label, testPrefix }: { items: { v: T; label: string }[]; value: T; onChange: (v: T) => void; color: string; label?: string; testPrefix?: string }) {
  return (
    <View style={{ marginTop: 14 }}>
      {label ? <Txt v="label" style={{ marginBottom: 8 }}>{label}</Txt> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {items.map((it) => <Chip key={String(it.v)} testID={testPrefix ? `${testPrefix}-${it.v}` : undefined} label={it.label} color={color} filled={it.v === value} onPress={() => onChange(it.v)} />)}
      </View>
    </View>
  );
}

export function Stepper({ label, value, onChange, step = 1, big = 5, min, max, unit, color, testID }: { label: string; value: number; onChange: (v: number) => void; step?: number; big?: number; min: number; max: number; unit?: string; color: string; testID?: string }) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, Math.round(v * 10) / 10)));
  const B = ({ t, d, id }: { t: string; d: number; id: string }) => (
    <Pressable testID={`${testID}-${id}`} accessibilityRole="button" accessibilityLabel={`${label} ${t}`} onPress={() => set(value + d)} style={{ width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
      <Txt v="h2">{t}</Txt>
    </Pressable>
  );
  return (
    <View style={{ marginTop: 18 }}>
      <Txt v="label" style={{ marginBottom: 8 }}>{label}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', gap: 8 }}><B t={`−${big}`} d={-big} id="bigdown" /><B t="−" d={-step} id="down" /></View>
        <Txt v="numLg" color={color} testID={testID} style={{ fontSize: 52, lineHeight: 56 }}>{value}{unit ? <Txt v="small"> {unit}</Txt> : null}</Txt>
        <View style={{ flexDirection: 'row', gap: 8 }}><B t="+" d={step} id="up" /><B t={`+${big}`} d={big} id="bigup" /></View>
      </View>
    </View>
  );
}

/** Asks for the microphone on a user tap (required on web, polite on native) and only then mounts the live view. */
export function MicGate({ color, children, why }: { color: string; children: ReactNode; why: string }) {
  const [st, setSt] = useState<'idle' | 'asking' | 'granted' | 'denied' | 'unavailable'>('idle');
  const ask = async () => {
    setSt('asking');
    const eng = getEngine();
    await eng.prepare();
    setSt(await eng.micPermission());
  };
  if (st === 'granted') return <>{children}</>;
  return (
    <View style={{ marginTop: 20 }}>
      <Hair />
      <Txt v="body" style={{ marginTop: 14 }}>{why}</Txt>
      {st === 'denied' && <Txt v="body" color={C.bad} style={{ marginTop: 10 }} testID="mic-denied">Microphone access is off. Enable it for this app in your device settings, then try again.</Txt>}
      {st === 'unavailable' && <Txt v="body" color={C.bad} style={{ marginTop: 10 }}>This device has no usable microphone.</Txt>}
      <Btn testID="enable-mic" label={st === 'asking' ? 'Waiting for permission…' : 'Enable microphone'} color={color} kind="accent" onPress={ask} disabled={st === 'asking'} style={{ marginTop: 14 }} />
    </View>
  );
}

/** Live frames from the mic, delivered to `onFrame` as they arrive (polled at ~40 fps). */
export function useLiveFrames(opts: Parameters<typeof useMic>[0], onFrame: (f: Frame) => void, enabled = true) {
  const mic = useMic(opts, enabled);
  const last = useRef(0);
  const cb = useRef(onFrame);
  cb.current = onFrame;
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      const fs = mic.frames.current;
      for (const f of fs) if (f.t > last.current) { last.current = f.t; cb.current(f); }
    }, 25);
    return () => clearInterval(id);
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return mic;
}

export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
