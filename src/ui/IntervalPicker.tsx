import React from 'react';
import { View } from 'react-native';
import { Chip, Btn } from '@/ui/kit';
import { Txt } from '@/ui/Txt';
import { C } from '@/ui/theme';
import { useApp } from '@/state/app';
import { INTERVALS } from '@/music/theory';

const ALL = INTERVALS.filter((x) => x.semis > 0).map((x) => x.semis);

/** Choose which intervals the ear-training interval exercises use (at least two stay on). */
export function IntervalPicker({ color = C.text }: { color?: string }) {
  const app = useApp();
  const cur = app.settings.intervals ?? ALL;
  const set = (next: number[]) => { if (next.length >= 2) app.updateSettings({ intervals: next }); };
  return (
    <View>
      <Txt v="small" style={{ marginBottom: 10 }}>Choose which intervals to practise. At least two must stay on.</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {INTERVALS.filter((i) => i.semis > 0).map((i) => {
          const on = cur.includes(i.semis);
          return <Chip key={i.semis} label={i.name} color={color} filled={on} testID={`iv-${i.semis}`} onPress={() => set(on ? cur.filter((x) => x !== i.semis) : [...cur, i.semis])} />;
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
        <Btn label="All" kind="secondary" style={{ flex: 1 }} testID="iv-all" onPress={() => set(ALL)} />
        <Btn label="3rds, 4th, 5th" kind="secondary" style={{ flex: 1 }} testID="iv-basic" onPress={() => set([3, 4, 5, 7])} />
      </View>
    </View>
  );
}
