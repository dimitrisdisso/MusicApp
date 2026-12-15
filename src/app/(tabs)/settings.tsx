import React, { useState } from 'react';
import { View, Pressable, Platform, Share } from 'react-native';
import { Screen, Hair, Chip, Section, Btn } from '@/ui/kit';
import { Txt } from '@/ui/Txt';
import { Glyph } from '@/ui/Glyph';
import { C, DISC_COLOR, R } from '@/ui/theme';
import { useApp } from '@/state/app';
import { DISCIPLINES, DISCIPLINE_INFO } from '@/exercises/types';
import { midiName, INTERVALS } from '@/music/theory';

const PRI = ['Off', 'Light', 'Normal', 'Focus'];
const MINUTES = [10, 15, 20, 30, 45, 60];

export default function Settings() {
  const app = useApp();
  const s = app.settings;
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState('');

  const exportData = async () => {
    const json = await app.repo!.exportJson();
    if (Platform.OS === 'web') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = 'etude-export.json';
      a.click();
      setNote('Exported to your downloads.');
    } else {
      await Share.share({ message: json, title: 'Etude export' });
    }
  };

  return (
    <Screen>
      <View style={{ paddingTop: 18 }}>
        <Txt v="label">Settings</Txt>
        <Txt v="display">Your practice</Txt>
      </View>

      <Section title="Daily plan length">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {MINUTES.map((m) => <Chip key={m} label={`${m} min`} color={C.text} filled={s.dailyMinutes === m} onPress={() => app.updateSettings({ dailyMinutes: m })} testID={`minutes-${m}`} />)}
        </View>
        <Txt v="small" style={{ marginTop: 10 }}>Used by Personalized training. Free practice has no limits.</Txt>
      </Section>

      <Section title="Priorities">
        <Txt v="small" style={{ marginBottom: 6 }}>How much of the daily plan each discipline gets. “Off” excludes it entirely.</Txt>
        {DISCIPLINES.map((d) => (
          <View key={d}>
            <Hair />
            <View style={{ paddingVertical: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <Glyph d={d} color={DISC_COLOR[d]} size={20} />
                <Txt v="h2">{DISCIPLINE_INFO[d].name}</Txt>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {PRI.map((label, v) => (
                  <Pressable key={label} testID={`pri-${d}-${v}`} accessibilityRole="button" accessibilityLabel={`${DISCIPLINE_INFO[d].name} ${label}`} onPress={() => app.updateSettings({ priorities: { ...s.priorities, [d]: v as 0 | 1 | 2 | 3 } })}
                    style={{ flex: 1, paddingVertical: 8, borderRadius: R.sm, alignItems: 'center', borderWidth: 1, borderColor: s.priorities[d] === v ? DISC_COLOR[d] : C.line, backgroundColor: s.priorities[d] === v ? DISC_COLOR[d] + '22' : 'transparent' }}>
                    <Txt v="small" color={s.priorities[d] === v ? C.text : C.textMute}>{label}</Txt>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        ))}
        <Hair />
      </Section>

      <Section title="Ear training intervals">
        <Txt v="small" style={{ marginBottom: 10 }}>Choose which intervals the interval exercises use. At least two must stay on.</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {INTERVALS.filter((i) => i.semis > 0).map((i) => {
            const on = (s.intervals ?? INTERVALS.filter((x) => x.semis > 0).map((x) => x.semis)).includes(i.semis);
            const cur = s.intervals ?? INTERVALS.filter((x) => x.semis > 0).map((x) => x.semis);
            return <Chip key={i.semis} label={`${i.name}`} color={C.text} filled={on} testID={`iv-${i.semis}`}
              onPress={() => { const next = on ? cur.filter((x) => x !== i.semis) : [...cur, i.semis]; if (next.length >= 2) app.updateSettings({ intervals: next }); }} />;
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Btn label="All" kind="secondary" style={{ flex: 1 }} testID="iv-all" onPress={() => app.updateSettings({ intervals: INTERVALS.filter((x) => x.semis > 0).map((x) => x.semis) })} />
          <Btn label="Thirds, 4th, 5th" kind="secondary" style={{ flex: 1 }} testID="iv-basic" onPress={() => app.updateSettings({ intervals: [3, 4, 5, 7] })} />
        </View>
      </Section>

      <Section title="Environment">
        <Pressable onPress={() => app.updateSettings({ quietMode: !s.quietMode })} testID="quiet" accessibilityRole="switch" accessibilityState={{ checked: s.quietMode }} accessibilityLabel="Quiet mode">
          <Hair />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Txt v="h2">Quiet mode</Txt>
              <Txt v="small">Keep the microphone off: plans skip singing and guitar listening exercises.</Txt>
            </View>
            <View style={{ width: 46, height: 26, borderRadius: 13, backgroundColor: s.quietMode ? C.text : C.surface3, padding: 3, alignItems: s.quietMode ? 'flex-end' : 'flex-start' }}>
              <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: s.quietMode ? C.ink : C.textMute }} />
            </View>
          </View>
          <Hair />
        </Pressable>
        <View style={{ paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}><Txt v="h2">Vocal range</Txt><Txt v="small">Measured in the Singing placement or “Find Your Range”.</Txt></View>
          <Txt v="num">{s.voiceLow !== undefined && s.voiceHigh !== undefined ? `${midiName(s.voiceLow)} – ${midiName(s.voiceHigh)}` : 'not measured'}</Txt>
        </View>
        <Hair />
      </Section>

      <Section title="Privacy">
        <Txt v="body">Everything lives on this device: progress, plans, songbook. The microphone is analysed in real time on the device. Audio is saved only if you record a take in the studio, and it stays on this device. Nothing is uploaded. There are no accounts and no network calls.</Txt>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <Btn label="Export my data" kind="secondary" style={{ flex: 1 }} onPress={exportData} testID="export" />
          {!confirm ? <Btn label="Erase everything" kind="secondary" style={{ flex: 1 }} onPress={() => setConfirm(true)} testID="erase" /> : <Btn label="Tap to confirm erase" kind="accent" color={C.bad} style={{ flex: 1 }} onPress={async () => { await app.eraseAll(); setConfirm(false); setNote('All local data erased.'); }} testID="erase-confirm" />}
        </View>
        {note ? <Txt v="small" color={C.good} style={{ marginTop: 10 }}>{note}</Txt> : null}
      </Section>
      <Section title="Credits">
        <Txt v="body">Piano, nylon guitar, bass, organ, strings and choir sounds: FluidR3_GM soundfont by Frank Wen, converted to samples by the midi-js-soundfonts project (Benjamin Gleitzman). Licensed under Creative Commons Attribution 3.0 (creativecommons.org/licenses/by/3.0/). Samples were trimmed to selected notes. Fonts: Inter, Instrument Serif and JetBrains Mono (SIL Open Font License 1.1). Built with Expo, React Native and react-native-audio-api (MIT).</Txt>
      </Section>
      <Txt v="label" style={{ marginTop: 30, textAlign: 'center' }}>Etude 0.1.0 · foundation build</Txt>
    </Screen>
  );
}
