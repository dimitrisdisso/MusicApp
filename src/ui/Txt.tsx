import React from 'react';
import { Text, TextProps, StyleSheet } from 'react-native';
import { C, F } from './theme';

type V = 'display' | 'title' | 'h2' | 'body' | 'small' | 'label' | 'num' | 'numLg' | 'italic';

const styles = StyleSheet.create({
  display: { fontFamily: F.display, fontSize: 44, lineHeight: 48, color: C.text, letterSpacing: -0.5 },
  title: { fontFamily: F.display, fontSize: 30, lineHeight: 34, color: C.text, letterSpacing: -0.2 },
  h2: { fontFamily: F.sansSemi, fontSize: 16, lineHeight: 22, color: C.text },
  body: { fontFamily: F.sans, fontSize: 15, lineHeight: 22, color: C.textDim },
  small: { fontFamily: F.sans, fontSize: 13, lineHeight: 18, color: C.textMute },
  label: { fontFamily: F.monoMed, fontSize: 10.5, lineHeight: 14, color: C.textMute, letterSpacing: 1.6, textTransform: 'uppercase' },
  num: { fontFamily: F.mono, fontSize: 14, color: C.text, fontVariant: ['tabular-nums'] },
  numLg: { fontFamily: F.display, fontSize: 64, lineHeight: 66, color: C.text, fontVariant: ['tabular-nums'] },
  italic: { fontFamily: F.displayItalic, fontSize: 20, lineHeight: 26, color: C.textDim },
});

export function Txt({ v = 'body', color, style, ...p }: TextProps & { v?: V; color?: string }) {
  return <Text {...p} style={[styles[v], color ? { color } : null, style]} />;
}
