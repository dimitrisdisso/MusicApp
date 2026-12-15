import React, { ReactNode, useRef } from 'react';
import { View, Pressable, StyleSheet, ScrollView, Platform, ViewStyle, Animated, StyleProp } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Txt } from './Txt';
import { C, R, S, F } from './theme';

export const tick = () => { if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {}); };
export const thud = () => { if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };

export function Screen({ children, scroll = true, pad = true, bottom = 0 }: { children: ReactNode; scroll?: boolean; pad?: boolean; bottom?: number }) {
  const inner = <View style={{ paddingHorizontal: pad ? S.pad : 0, paddingBottom: 32 + bottom }}>{children}</View>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'left', 'right']}>
      {scroll ? <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>{inner}</ScrollView> : <View style={{ flex: 1, paddingHorizontal: pad ? S.pad : 0 }}>{children}</View>}
    </SafeAreaView>
  );
}

export function TopBar({ title, right, onBack, accent }: { title?: string; right?: ReactNode; onBack?: () => void; accent?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} hitSlop={12} style={{ paddingVertical: 8, paddingRight: 16 }}>
        <Txt v="small" color={accent ?? C.textDim} style={{ fontFamily: F.sansMed }}>‹  Back</Txt>
      </Pressable>
      {title ? <Txt v="label" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>{title}</Txt> : <View style={{ flex: 1 }} />}
      <View style={{ minWidth: 60, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

type BtnKind = 'primary' | 'secondary' | 'ghost' | 'accent';
export function Btn({ label, onPress, kind = 'primary', color, disabled, small, style, testID }: { label: string; onPress?: () => void; kind?: BtnKind; color?: string; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  const scale = useRef(new Animated.Value(1)).current;
  const bg = kind === 'primary' ? C.text : kind === 'accent' ? color ?? C.text : 'transparent';
  const fg = kind === 'primary' || kind === 'accent' ? C.ink : C.text;
  const border = kind === 'secondary' ? C.line : 'transparent';
  return (
    <Animated.View style={[{ transform: [{ scale }], opacity: disabled ? 0.35 : 1 }, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPressIn={() => Animated.timing(scale, { toValue: 0.97, duration: 80, useNativeDriver: Platform.OS !== 'web' }).start()}
        onPressOut={() => Animated.timing(scale, { toValue: 1, duration: 120, useNativeDriver: Platform.OS !== 'web' }).start()}
        onPress={() => { thud(); onPress?.(); }}
        style={{ backgroundColor: bg, borderColor: border, borderWidth: kind === 'secondary' ? 1 : 0, borderRadius: R.md, paddingVertical: small ? 10 : 15, paddingHorizontal: small ? 14 : 20, alignItems: 'center', justifyContent: 'center' }}
      >
        <Txt v="h2" color={kind === 'ghost' ? color ?? C.textDim : fg} style={{ fontSize: small ? 13.5 : 15.5 }}>{label}</Txt>
      </Pressable>
    </Animated.View>
  );
}

export function Hair({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth * 2, backgroundColor: C.line }, style]} />;
}

export function Bar({ value, color = C.text, height = 3, track = C.line }: { value: number; color?: string; height?: number; track?: string }) {
  return (
    <View style={{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height, backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

export function Chip({ label, color = C.textDim, filled, onPress, testID }: { label: string; color?: string; filled?: boolean; onPress?: () => void; testID?: string }) {
  const body = (
    <View style={{ borderRadius: R.pill, paddingVertical: 5, paddingHorizontal: 11, borderWidth: 1, borderColor: filled ? color : C.line, backgroundColor: filled ? color : 'transparent' }}>
      <Txt v="label" color={filled ? C.ink : color} style={{ letterSpacing: 1 }}>{label}</Txt>
    </View>
  );
  return onPress ? <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={() => { tick(); onPress(); }}>{body}</Pressable> : body;
}

export function Section({ title, right, children, style }: { title: string; right?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: S.xxl }, style]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: S.md }}>
        <Txt v="label">{title}</Txt>
        {right}
      </View>
      {children}
    </View>
  );
}

/** Segmented input-level meter (mic). */
export function LevelMeter({ level, color = C.good, segments = 24 }: { level: number; color?: string; segments?: number }) {
  const lit = Math.round(Math.max(0, Math.min(1, level)) * segments);
  return (
    <View style={{ flexDirection: 'row', gap: 2, height: 10 }}>
      {Array.from({ length: segments }, (_, i) => (
        <View key={i} style={{ flex: 1, borderRadius: 1, backgroundColor: i < lit ? (i > segments * 0.85 ? C.bad : color) : C.surface3 }} />
      ))}
    </View>
  );
}
