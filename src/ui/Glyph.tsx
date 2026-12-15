import React from 'react';
import Svg, { Path, Circle, Line, Rect } from 'react-native-svg';
import type { Discipline } from '@/exercises/types';

/** Hand-drawn line glyphs, one per discipline (no icon-pack look). */
export function Glyph({ d, size = 28, color = '#fff', stroke = 1.5 }: { d: Discipline; size?: number; color?: string; stroke?: number }) {
  const p = { stroke: color, strokeWidth: stroke, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      {d === 'vocals' && (
        <>
          <Path d="M2 16 C5 6, 8 6, 11 16 S17 26, 20 16 S26 8, 30 16" {...p} />
          <Line x1="2" y1="16" x2="30" y2="16" {...p} strokeOpacity={0.25} />
        </>
      )}
      {d === 'guitar' && (
        <>
          {[8, 12, 16, 20, 24].map((y, i) => <Line key={y} x1="3" y1={y} x2="29" y2={y} {...p} strokeWidth={stroke * (0.6 + i * 0.12)} />)}
          <Line x1="11" y1="5" x2="11" y2="27" {...p} strokeOpacity={0.5} />
          <Circle cx="19" cy="16" r="2.6" fill={color} />
        </>
      )}
      {d === 'theory' && (
        <>
          <Circle cx="16" cy="16" r="12" {...p} />
          <Circle cx="16" cy="16" r="6" {...p} strokeOpacity={0.5} />
          <Line x1="16" y1="4" x2="16" y2="9" {...p} />
          <Circle cx="16" cy="4" r="1.6" fill={color} />
        </>
      )}
      {d === 'ear' && (
        <>
          <Path d="M20 6 C14 3, 8 7, 9 13 C10 17, 14 17, 14 21 C14 25, 19 26, 22 23" {...p} />
          <Path d="M17 11 C17 9, 20 9, 20 12 C20 14, 18 15, 18 17" {...p} strokeOpacity={0.7} />
          <Path d="M25 10 C27.5 13, 27.5 18, 25 21" {...p} strokeOpacity={0.45} />
        </>
      )}
      {d === 'rhythm' && (
        <>
          {[4, 10, 16, 22].map((x, i) => <Rect key={x} x={x} y={[18, 8, 13, 5][i]} width="4" height={[8, 18, 13, 21][i]} rx="1" {...p} />)}
        </>
      )}
      {d === 'songwriting' && (
        <>
          {[9, 13, 17, 21, 25].map((y) => <Line key={y} x1="3" y1={y} x2="29" y2={y} {...p} strokeOpacity={0.35} strokeWidth={1} />)}
          <Path d="M13 21 V5 L22 8" {...p} />
          <Circle cx="10.5" cy="21.5" r="3" fill={color} />
        </>
      )}
    </Svg>
  );
}
