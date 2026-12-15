import React, { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Screen, Hair, TopBar } from '@/ui/kit';
import { Txt } from '@/ui/Txt';
import { C } from '@/ui/theme';
import { useApp } from '@/state/app';
import type { SongRecord } from '@/db/types';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function summary(s: SongRecord): string {
  const d: any = s.data;
  if (s.kind === 'progression') return d.sections.map((x: any) => `${x.name}: ${x.chords.join(' – ')}`).join('\n');
  if (s.kind === 'lyrics') return d.lines.join('\n');
  if (s.kind === 'structure') return d.sections.join(' → ');
  return `${d.key}  ·  ${d.chords.join(' – ')}\n${d.notes.filter((n: number | null) => n !== null).length} notes`;
}

export default function Songbook() {
  const app = useApp();
  const [songs, setSongs] = useState<SongRecord[]>([]);
  const load = () => app.repo?.songs().then(setSongs);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen>
      <TopBar title="Songbook" />
      <Txt v="display" style={{ marginTop: 6 }}>Songbook</Txt>
      <Txt v="body" style={{ marginTop: 6 }}>Things you wrote in Songwriting. Stored on this device only.</Txt>
      <View style={{ marginTop: 22 }}>
        {songs.length === 0 && <Txt v="body" testID="empty">Nothing saved yet. In a songwriting exercise, press Save.</Txt>}
        {songs.map((s) => {
          const dt = new Date(s.createdAt);
          return (
            <View key={s.id}>
              <Hair />
              <View style={{ paddingVertical: 14 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Txt v="h2">{s.title}</Txt>
                  <Txt v="label">{dt.getDate()} {MON[dt.getMonth()]} · {s.kind}</Txt>
                </View>
                <Txt v="body" style={{ marginTop: 6 }}>{summary(s)}</Txt>
                <Pressable onPress={async () => { await app.repo!.deleteSong(s.id!); load(); }} accessibilityRole="button" accessibilityLabel="Delete" style={{ marginTop: 8 }}><Txt v="small" color={C.bad}>Delete</Txt></Pressable>
              </View>
            </View>
          );
        })}
        {songs.length > 0 && <Hair />}
      </View>
    </Screen>
  );
}
