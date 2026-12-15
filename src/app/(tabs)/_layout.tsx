import React from 'react';
import { View, Pressable } from 'react-native';
import { Tabs, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Circle, Path, Rect } from 'react-native-svg';
import { Txt } from '@/ui/Txt';
import { C } from '@/ui/theme';
import { tick } from '@/ui/kit';

const LABELS: Record<string, string> = { index: 'Today', practice: 'Practice', tools: 'Tools', progress: 'Progress', settings: 'Settings' };

function Icon({ name, color }: { name: string; color: string }) {
  const p = { stroke: color, strokeWidth: 1.6, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      {name === 'index' && (<><Line x1="4" y1="6" x2="20" y2="6" {...p} /><Line x1="4" y1="12" x2="15" y2="12" {...p} /><Line x1="4" y1="18" x2="18" y2="18" {...p} /><Circle cx="20" cy="12" r="1.2" fill={color} /></>)}
      {name === 'practice' && (<><Circle cx="12" cy="12" r="8" {...p} /><Circle cx="12" cy="12" r="3" {...p} /><Line x1="12" y1="2" x2="12" y2="4" {...p} /></>)}
      {name === 'tools' && (<><Rect x="4" y="4" width="7" height="7" {...p} /><Rect x="13" y="4" width="7" height="7" {...p} /><Rect x="4" y="13" width="7" height="7" {...p} /><Circle cx="16.5" cy="16.5" r="3.5" {...p} /></>)}
      {name === 'progress' && (<><Path d="M3 18 L9 11 L13 15 L21 5" {...p} /><Line x1="3" y1="21" x2="21" y2="21" {...p} strokeOpacity={0.4} /></>)}
      {name === 'settings' && (<><Line x1="4" y1="8" x2="20" y2="8" {...p} /><Circle cx="9" cy="8" r="2.2" {...p} fill={C.bg} /><Line x1="4" y1="16" x2="20" y2="16" {...p} /><Circle cx="15" cy="16" r="2.2" {...p} fill={C.bg} /></>)}
      <Rect x="0" y="0" width="0" height="0" />
    </Svg>
  );
}

const PATHS: Record<string, string> = { index: '/', practice: '/practice', tools: '/tools', progress: '/progress', settings: '/settings' };

function TabBar({ state }: any) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line, paddingBottom: Math.max(insets.bottom, 8), paddingTop: 8 }}>
      {state.routes.map((r: any, i: number) => {
        const focused = state.index === i;
        const color = focused ? C.text : C.textMute;
        return (
          <Pressable key={r.key} testID={`tab-${r.name}`} accessibilityRole="tab" accessibilityLabel={LABELS[r.name]} accessibilityState={{ selected: focused }}
            onPress={() => { tick(); if (!focused) router.navigate(PATHS[r.name] as any); }} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 4 }}>
            <Icon name={r.name} color={color} />
            <Txt v="label" color={color} style={{ fontSize: 9.5, letterSpacing: 1.2 }}>{LABELS[r.name]}</Txt>
            {focused && <View style={{ position: 'absolute', top: -9, width: 22, height: 2, backgroundColor: C.text }} />}
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="practice" />
      <Tabs.Screen name="tools" />
      <Tabs.Screen name="progress" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
