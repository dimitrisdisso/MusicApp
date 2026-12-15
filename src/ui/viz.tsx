import React, { useState } from 'react';
import { View, Pressable, LayoutChangeEvent } from 'react-native';
import Svg, { Line, Circle, Rect, Path, Polyline, G, Text as SText, Polygon } from 'react-native-svg';
import { C, F, DISC_COLOR } from './theme';
import { isBlack, midiName, FLAT_ORDER, SHARP_ORDER, CIRCLE_MAJOR, noteName, relativeMinor, majorKeySignature, STRING_NAMES } from '@/music/theory';
import { Txt } from './Txt';
import { DISCIPLINES, Discipline, DISCIPLINE_INFO } from '@/exercises/types';
import { Glyph } from './Glyph';

// ------------------------------------------------------------------ piano
export function Piano({ from, to, highlight = [], selected = [], locked = [], onPress, color = C.text, labelAll, height = 120 }: {
  from: number; to: number; highlight?: number[]; selected?: number[]; locked?: number[]; onPress?: (midi: number) => void; color?: string; labelAll?: boolean; height?: number;
}) {
  const [w, setW] = useState(320);
  const whites: number[] = [];
  for (let m = from; m <= to; m++) if (!isBlack(m)) whites.push(m);
  const kw = w / whites.length;
  const bw = Math.min(kw * 0.62, 26);
  const state = (m: number) => (locked.includes(m) ? 'locked' : selected.includes(m) ? 'sel' : highlight.includes(m) ? 'hi' : 'none');
  const fill = (m: number, black: boolean) => {
    const s = state(m);
    if (s === 'sel' || s === 'hi') return color;
    if (s === 'locked') return color + 'AA';
    return black ? '#07080A' : '#E9E5DC';
  };
  const label = (m: number, black: boolean) => {
    const s = state(m);
    const show = labelAll || s !== 'none' || (!black && m % 12 === 0);
    if (!show) return null;
    const on = s !== 'none';
    return <Txt v="label" color={on ? C.ink : '#6a6a6a'} style={{ fontSize: black ? 8 : 9, letterSpacing: 0, textAlign: 'center' }}>{midiName(m, !black && m % 12 === 0 && s === 'none')}</Txt>;
  };
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ height, width: '100%' }}>
      <View style={{ flexDirection: 'row', height }}>
        {whites.map((m) => (
          <Pressable key={m} testID={`key-${m}`} accessibilityLabel={`Key ${midiName(m)}`} disabled={!onPress || state(m) === 'locked'} onPress={() => onPress?.(m)}
            style={{ width: kw, height, backgroundColor: fill(m, false), borderRightWidth: 1, borderColor: '#0C0D0F', borderBottomLeftRadius: 4, borderBottomRightRadius: 4, justifyContent: 'flex-end', paddingBottom: 6 }}>
            {label(m, false)}
          </Pressable>
        ))}
      </View>
      {whites.map((m, i) => {
        const bm = m + 1;
        if (bm > to || !isBlack(bm)) return null;
        return (
          <Pressable key={bm} testID={`key-${bm}`} accessibilityLabel={`Key ${midiName(bm)}`} disabled={!onPress || state(bm) === 'locked'} onPress={() => onPress?.(bm)}
            style={{ position: 'absolute', left: (i + 1) * kw - bw / 2, top: 0, width: bw, height: height * 0.62, backgroundColor: fill(bm, true), borderBottomLeftRadius: 3, borderBottomRightRadius: 3, justifyContent: 'flex-end', paddingBottom: 4, borderWidth: state(bm) !== 'none' ? 0 : 1, borderColor: '#000' }}>
            {label(bm, true)}
          </Pressable>
        );
      })}
    </View>
  );
}

// ------------------------------------------------------------------ fretboard (low E at bottom)
export function Fretboard({ marks, frets = 12, color = C.text, height = 150, onPress }: { marks: { string: number; fret: number; label?: string; color?: string; dim?: boolean }[]; frets?: number; color?: string; height?: number; onPress?: (string: number, fret: number) => void }) {
  const [w, setW] = useState(340);
  const left = 26, right = 8, top = 12, bottom = 22;
  const fw = (w - left - right) / frets;
  const sh = (height - top - bottom) / 5;
  const sy = (s: number) => top + (5 - s) * sh;
  const fx = (f: number) => left + (f - 0.5) * fw;
  const dots = [3, 5, 7, 9, 12, 15];
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', height }}>
      <Svg width={w} height={height}>
        <Rect x={left} y={top} width={w - left - right} height={height - top - bottom} fill="#17140F" rx={3} />
        {Array.from({ length: frets + 1 }, (_, f) => <Line key={f} x1={left + f * fw} x2={left + f * fw} y1={top} y2={height - bottom} stroke={f === 0 ? C.text : '#3b3b38'} strokeWidth={f === 0 ? 3 : 1} />)}
        {dots.filter((d) => d <= frets).map((d) => d === 12 ? (
          <G key={d}><Circle cx={fx(d)} cy={top + sh * 1.5} r={3} fill="#2e2c27" /><Circle cx={fx(d)} cy={top + sh * 3.5} r={3} fill="#2e2c27" /></G>
        ) : <Circle key={d} cx={fx(d)} cy={top + sh * 2.5} r={3} fill="#2e2c27" />)}
        {Array.from({ length: 6 }, (_, s) => <Line key={s} x1={left} x2={w - right} y1={sy(s)} y2={sy(s)} stroke="#a79f8c" strokeWidth={0.8 + (5 - s) * 0 + (5 - s === 5 ? 0 : 0) + (s === 0 ? 2.2 : s === 1 ? 1.8 : s === 2 ? 1.4 : s === 3 ? 1.1 : s === 4 ? 0.9 : 0.7)} strokeOpacity={0.8} />)}
        {STRING_NAMES.map((n, s) => <SText key={s} x={8} y={sy(s) + 4} fontSize={10} fill={C.textMute} fontFamily={F.mono}>{n}</SText>)}
        {Array.from({ length: frets }, (_, i) => i + 1).filter((f) => [3, 5, 7, 9, 12].includes(f)).map((f) => <SText key={f} x={fx(f)} y={height - 6} fontSize={9.5} fill={C.textMute} textAnchor="middle" fontFamily={F.mono}>{f}</SText>)}
        {marks.map((m, i) => (
          <G key={i}>
            <Circle cx={m.fret === 0 ? left - 2 : fx(m.fret)} cy={sy(m.string)} r={m.dim ? 8 : 9} fill={m.color ?? color} opacity={m.dim ? 0.55 : 1} />
            <SText x={m.fret === 0 ? left - 2 : fx(m.fret)} y={sy(m.string) + 3.8} fontSize={m.dim ? 9 : 10.5} fontFamily={F.monoMed} fill={C.ink} textAnchor="middle">{m.label ?? ''}</SText>
          </G>
        ))}
      </Svg>
      {onPress && Array.from({ length: 6 }, (_, st) => Array.from({ length: frets + 1 }, (_, f) => (
        <Pressable key={`${st}-${f}`} testID={`fb-${st}-${f}`} accessibilityLabel={`String ${st + 1} fret ${f}`} onPress={() => onPress(st, f)}
          style={{ position: 'absolute', left: f === 0 ? 0 : left + (f - 1) * fw, width: f === 0 ? left : fw, top: sy(st) - sh / 2, height: sh }} />
      )))}
    </View>
  );
}

// ------------------------------------------------------------------ chord box
export function ChordBox({ frets, color = C.text, name, fingers, baseFret }: { frets: (number | 'x')[]; color?: string; name?: string; fingers?: number[]; baseFret?: number }) {
  const W = 130, H = 150, l = 22, t = 30, sw = (W - l - 14) / 5, fh = (H - t - 8) / 4;
  const base = baseFret ?? Math.max(1, Math.min(...frets.filter((f): f is number => typeof f === 'number' && f > 0)));
  const off = baseFret !== undefined ? (baseFret > 1 ? baseFret - 1 : 0) : base > 3 ? base - 1 : 0;
  return (
    <Svg width={W} height={H}>
      {name ? <SText x={W / 2} y={14} fontSize={15} fontFamily={F.display} fill={C.text} textAnchor="middle">{name}</SText> : null}
      {off ? <SText x={4} y={t + fh * 0.65} fontSize={10} fill={C.textMute} fontFamily={F.mono}>{base}fr</SText> : null}
      <Line x1={l} x2={l + sw * 5} y1={t} y2={t} stroke={off ? C.textMute : C.text} strokeWidth={off ? 1 : 3.5} />
      {[1, 2, 3, 4].map((i) => <Line key={i} x1={l} x2={l + sw * 5} y1={t + i * fh} y2={t + i * fh} stroke="#3b3b38" strokeWidth={1} />)}
      {Array.from({ length: 6 }, (_, s) => <Line key={s} x1={l + s * sw} x2={l + s * sw} y1={t} y2={t + fh * 4} stroke="#8a8578" strokeWidth={1} />)}
      {frets.map((f, s) =>
        f === 'x' ? <SText key={s} x={l + s * sw} y={t - 7} fontSize={12} fill={C.textMute} textAnchor="middle" fontFamily={F.mono}>×</SText>
        : f === 0 ? <Circle key={s} cx={l + s * sw} cy={t - 10} r={3.8} stroke={C.textDim} strokeWidth={1.2} fill="none" />
        : <G key={s}><Circle cx={l + s * sw} cy={t + (f - off - 0.5) * fh} r={7.5} fill={color} />{fingers?.[s] ? <SText x={l + s * sw} y={t + (f - off - 0.5) * fh + 3.5} fontSize={10} fontFamily={F.monoMed} fill={C.ink} textAnchor="middle">{fingers[s]}</SText> : null}</G>,
      )}
    </Svg>
  );
}

// ------------------------------------------------------------------ key signature on a treble staff
export function KeySig({ sig, minor, color = C.text }: { sig: number; minor?: boolean; color?: string }) {
  const W = 220, H = 110, top = 30, sp = 10;
  const stepY = (step: number) => top + step * (sp / 2);
  const sharpSteps = [0, 3, -1, 2, 5, 1, 4];
  const flatSteps = [4, 1, 5, 2, 6, 3, 7];
  const n = Math.abs(sig);
  const steps = sig >= 0 ? sharpSteps : flatSteps;
  return (
    <Svg width={W} height={H}>
      {[0, 1, 2, 3, 4].map((i) => <Line key={i} x1={8} x2={W - 8} y1={top + i * sp} y2={top + i * sp} stroke={C.textDim} strokeWidth={1} />)}
      {/* stylised G clef */}
      <Path d={`M30 ${top + 38} C22 ${top + 38}, 20 ${top + 28}, 28 ${top + 24} C36 ${top + 20}, 40 ${top + 6}, 32 ${top - 6} C27 ${top - 14}, 22 ${top - 4}, 28 ${top + 14} L32 ${top + 40} C33 ${top + 50}, 24 ${top + 52}, 22 ${top + 46}`} stroke={C.text} strokeWidth={2} fill="none" strokeLinecap="round" />
      <Circle cx={30} cy={top + 31} r={4.6} stroke={C.text} strokeWidth={1.6} fill="none" />
      {Array.from({ length: n }, (_, i) => (
        <SText key={i} x={56 + i * 17} y={stepY(steps[i]) + (sig >= 0 ? 5 : 6)} fontSize={sig >= 0 ? 26 : 24} fill={color} fontFamily={F.sans}>{sig >= 0 ? '♯' : '♭'}</SText>
      ))}
      {n === 0 && <SText x={W / 2 + 10} y={top + 24} fontSize={12} fill={C.textMute} textAnchor="middle" fontFamily={F.mono}>no accidentals</SText>}
      {minor && <SText x={W - 12} y={H - 6} fontSize={9} fill={C.textMute} textAnchor="end" fontFamily={F.mono}>shared by relative minor</SText>}
    </Svg>
  );
}

// ------------------------------------------------------------------ circle of fifths
function sector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const p = (r: number, a: number) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M${x0} ${y0} A${r1} ${r1} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 0 0 ${x3} ${y3} Z`;
}
export function CircleOfFifths({ highlight = [], size = 250, color = C.text, onPick }: { highlight?: number[]; size?: number; color?: string; onPick?: (i: number) => void }) {
  const cx = size / 2, cy = size / 2, R1 = size / 2 - 2, R0 = R1 * 0.7, R00 = R0 * 0.62;
  return (
    <Svg width={size} height={size}>
      {CIRCLE_MAJOR.map((k, i) => {
        const a0 = ((i - 0.5) * 30 * Math.PI) / 180, a1 = ((i + 0.5) * 30 * Math.PI) / 180, am = (i * 30 * Math.PI) / 180;
        const hi = highlight.includes(i);
        const tx = (r: number) => cx + r * Math.sin(am);
        const ty = (r: number) => cy - r * Math.cos(am);
        const mn = relativeMinor(k);
        return (
          <G key={i} onPress={() => onPick?.(i)}>
            <Path d={sector(cx, cy, R0 + 1, R1, a0, a1)} fill={hi ? color : C.surface2} stroke={C.bg} strokeWidth={1.5} />
            <Path d={sector(cx, cy, R00, R0 - 1, a0, a1)} fill={hi ? color + '66' : C.surface} stroke={C.bg} strokeWidth={1.5} />
            <SText x={tx((R0 + R1) / 2)} y={ty((R0 + R1) / 2) + 5} fontSize={15} fill={hi ? C.ink : C.text} textAnchor="middle" fontFamily={F.display}>{noteName(k)}</SText>
            <SText x={tx((R0 + R00) / 2)} y={ty((R0 + R00) / 2) + 3.5} fontSize={10.5} fill={C.textDim} textAnchor="middle" fontFamily={F.mono}>{noteName(mn)}m</SText>
          </G>
        );
      })}
      <SText x={cx} y={cy + 4} fontSize={9} fill={C.textMute} textAnchor="middle" fontFamily={F.mono}>FIFTHS</SText>
    </Svg>
  );
}

// ------------------------------------------------------------------ live pitch trace
export interface TracePoint { t: number; midi: number | null }
export function PitchTrace({ points, now, windowMs = 4000, target, tolCents = 30, octaveAgnostic = false, color = C.text, height = 150, centre, span = 6 }: {
  points: TracePoint[]; now: number; windowMs?: number; target: (t: number) => number | null; tolCents?: number; octaveAgnostic?: boolean; color?: string; height?: number; centre: number; span?: number;
}) {
  const [w, setW] = useState(340);
  const lo = centre - span, hi = centre + span;
  const x = (t: number) => ((t - (now - windowMs)) / windowMs) * w;
  const y = (m: number) => height - ((m - lo) / (hi - lo)) * height;
  const fold = (m: number, tg: number | null) => {
    if (!octaveAgnostic || tg === null) return m;
    let d = m - tg;
    d = ((((d + 6) % 12) + 12) % 12) - 6;
    return tg + d;
  };
  const tpts: string[] = [];
  for (let t = now - windowMs; t <= now + 200; t += 60) {
    const tg = target(t);
    if (tg !== null) tpts.push(`${x(t)},${y(tg)}`);
  }
  const bandTop = target(now) !== null ? y(target(now)! + tolCents / 100) : 0;
  const bandH = target(now) !== null ? y(target(now)! - tolCents / 100) - bandTop : 0;
  const segs: string[][] = [];
  let cur: string[] = [];
  let prev: number | null = null;
  for (const p of points) {
    if (p.t < now - windowMs - 100) continue;
    if (p.midi === null || (prev !== null && p.t - prev > 140)) { if (cur.length) segs.push(cur); cur = []; }
    if (p.midi !== null) {
      const m = fold(p.midi, target(p.t));
      if (m >= lo - 1 && m <= hi + 1) cur.push(`${x(p.t)},${y(m)}`); else { if (cur.length) segs.push(cur); cur = []; }
      prev = p.t;
    }
  }
  if (cur.length) segs.push(cur);
  const grid = [];
  for (let m = Math.ceil(lo); m <= hi; m++) grid.push(m);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', height, backgroundColor: C.surface, borderRadius: 10, overflow: 'hidden' }}>
      <Svg width={w} height={height}>
        {grid.map((m) => <Line key={m} x1={0} x2={w} y1={y(m)} y2={y(m)} stroke={C.lineSoft} strokeWidth={1} />)}
        {target(now) !== null && <Rect x={0} y={bandTop} width={w} height={bandH} fill={color} opacity={0.14} />}
        {tpts.length > 1 && <Polyline points={tpts.join(' ')} stroke={color} strokeWidth={1.5} strokeDasharray="4 4" fill="none" opacity={0.75} />}
        {segs.map((s, i) => (s.length > 1 ? <Polyline key={i} points={s.join(' ')} stroke={C.text} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : <Circle key={i} cx={parseFloat(s[0])} cy={parseFloat(s[0].split(',')[1])} r={2} fill={C.text} />))}
        <Line x1={w - 1} x2={w - 1} y1={0} y2={height} stroke={C.line} />
      </Svg>
    </View>
  );
}

/** Horizontal cents needle (−50…+50). */
export function CentsNeedle({ cents, tol, color = C.good }: { cents: number | null; tol: number; color?: string }) {
  const clamp = Math.max(-60, Math.min(60, cents ?? 0));
  const pos = ((clamp + 60) / 120) * 100;
  const inTol = cents !== null && Math.abs(cents) <= tol;
  return (
    <View style={{ height: 26, justifyContent: 'center' }}>
      <View style={{ height: 2, backgroundColor: C.line, borderRadius: 1 }} />
      <View style={{ position: 'absolute', left: `${((60 - tol) / 120) * 100}%`, width: `${(tol * 2 / 120) * 100}%`, height: 8, top: 9, backgroundColor: color + '33', borderRadius: 2 }} />
      <View style={{ position: 'absolute', left: '50%', width: 1, height: 14, top: 6, backgroundColor: C.textMute }} />
      {cents !== null && <View style={{ position: 'absolute', left: `${pos}%`, marginLeft: -3, width: 6, height: 20, top: 3, borderRadius: 3, backgroundColor: inTol ? color : C.warn }} />}
    </View>
  );
}

// ------------------------------------------------------------------ rhythm lane
export function RhythmLane({ beatsPerBar, expected, guide, hits, playhead, color = C.text, gridDiv = 2, height = 84, showExpected = true }: {
  beatsPerBar: number; expected: number[]; guide?: number[][]; hits: { pos: number; err: number | null }[]; playhead: number | null; color?: string; gridDiv?: number; height?: number; showExpected?: boolean;
}) {
  const [w, setW] = useState(340);
  const pad = 12;
  const x = (b: number) => pad + (b / beatsPerBar) * (w - pad * 2);
  const ticks = [];
  for (let b = 0; b < beatsPerBar * gridDiv; b++) ticks.push(b / gridDiv);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', height, backgroundColor: C.surface, borderRadius: 10, overflow: 'hidden' }}>
      <Svg width={w} height={height}>
        {ticks.map((b, i) => <Line key={i} x1={x(b)} x2={x(b)} y1={b % 1 === 0 ? 10 : 24} y2={height - (b % 1 === 0 ? 10 : 24)} stroke={b % 1 === 0 ? C.line : C.lineSoft} strokeWidth={b % 1 === 0 ? 1.5 : 1} />)}
        {Array.from({ length: beatsPerBar }, (_, i) => <SText key={i} x={x(i) + 3} y={18} fontSize={9.5} fill={C.textMute} fontFamily={F.mono}>{i + 1}</SText>)}
        {(guide ?? []).map((g, gi) => g.map((b, i) => <Rect key={`${gi}-${i}`} x={x(b) - 3} y={height - 22} width={6} height={6} fill={C.textMute} transform={`rotate(45 ${x(b)} ${height - 19})`} />))}
        {showExpected && expected.map((b, i) => <Circle key={i} cx={x(b)} cy={height / 2} r={9} stroke={color} strokeWidth={1.8} fill="none" />)}
        {hits.map((h, i) => <Circle key={i} cx={x(h.pos)} cy={height / 2} r={4.5} fill={h.err === null ? C.bad : Math.abs(h.err) < 45 ? C.good : Math.abs(h.err) < 90 ? C.warn : C.bad} />)}
        {playhead !== null && <Line x1={x(playhead * beatsPerBar)} x2={x(playhead * beatsPerBar)} y1={4} y2={height - 4} stroke={color} strokeWidth={2} />}
      </Svg>
    </View>
  );
}

// ------------------------------------------------------------------ radar
export function SkillRadar({ ratings, size = 260 }: { ratings: Record<Discipline, number>; size?: number }) {
  const cx = size / 2, cy = size / 2, R = size / 2 - 38;
  const pt = (i: number, v: number) => {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v] as const;
  };
  const poly = DISCIPLINES.map((d, i) => pt(i, Math.max(0.04, ratings[d] / 100)).join(',')).join(' ');
  return (
    <View style={{ width: size, height: size, alignSelf: 'center' }}>
      <Svg width={size} height={size}>
        {[0.25, 0.5, 0.75, 1].map((r) => <Polygon key={r} points={DISCIPLINES.map((_d, i) => pt(i, r).join(',')).join(' ')} stroke={C.line} strokeWidth={1} fill="none" />)}
        {DISCIPLINES.map((_d, i) => <Line key={i} x1={cx} y1={cy} x2={pt(i, 1)[0]} y2={pt(i, 1)[1]} stroke={C.lineSoft} />)}
        <Polygon points={poly} fill={C.text} fillOpacity={0.08} stroke={C.text} strokeWidth={1.6} />
        {DISCIPLINES.map((d, i) => { const [x, y] = pt(i, Math.max(0.04, ratings[d] / 100)); return <Circle key={d} cx={x} cy={y} r={5} fill={DISC_COLOR[d]} />; })}
      </Svg>
      {DISCIPLINES.map((d, i) => {
        const [x, y] = pt(i, 1.2);
        return (
          <View key={d} style={{ position: 'absolute', left: x - 22, top: y - 14, width: 44, alignItems: 'center' }}>
            <Glyph d={d} size={20} color={DISC_COLOR[d]} />
            <Txt v="label" style={{ fontSize: 8.5, letterSpacing: 0.4, marginTop: 1 }}>{ratings[d]}</Txt>
          </View>
        );
      })}
    </View>
  );
}

export function ScoreRing({ score, size = 150, color = C.text }: { score: number; size?: number; color?: string }) {
  const r = size / 2 - 8, c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.line} strokeWidth={4} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={4} fill="none" strokeDasharray={`${(c * score) / 100} ${c}`} strokeLinecap="round" rotation={-90} origin={`${size / 2}, ${size / 2}`} />
      </Svg>
      <Txt v="numLg" style={{ fontSize: size * 0.4, lineHeight: size * 0.44 }}>{Math.round(score)}</Txt>
    </View>
  );
}

export function WeekBars({ data, color = C.text }: { data: { key: string; minutes: number }[]; color?: string }) {
  const max = Math.max(10, ...data.map((d) => d.minutes));
  const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 64 }}>
      {data.map((d, i) => {
        const dow = new Date(d.key + 'T12:00:00').getDay();
        return (
          <View key={d.key} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ width: '100%', height: Math.max(2, (d.minutes / max) * 44), backgroundColor: i === 6 ? color : C.surface3, borderRadius: 2 }} />
            <Txt v="label" style={{ marginTop: 6, fontSize: 9.5, letterSpacing: 0 }}>{DAYS[dow]}</Txt>
          </View>
        );
      })}
    </View>
  );
}

export function VisualView({ v, color }: { v: import('@/exercises/types').Visual; color: string }) {
  switch (v.type) {
    case 'piano': return <Piano from={v.from ?? 48} to={v.to ?? 76} highlight={v.highlight} color={color} labelAll={v.labelHighlight} />;
    case 'fretboard': return <Fretboard marks={v.marks} frets={v.frets} color={color} />;
    case 'keysig': return <View style={{ alignItems: 'center' }}><KeySig sig={v.sig} minor={v.minor} color={color} /></View>;
    case 'circle': return <View style={{ alignItems: 'center' }}><CircleOfFifths highlight={v.highlight} color={color} size={236} /></View>;
    case 'chordbox': return <View style={{ alignItems: 'center' }}><ChordBox frets={v.frets} name={v.name} color={color} /></View>;
    case 'big': return (
      <View style={{ alignItems: 'center', paddingVertical: 14 }}>
        <Txt v="title" style={{ textAlign: 'center', fontSize: v.text.length > 20 ? 26 : 34 }}>{v.text}</Txt>
        {v.sub ? <Txt v="small" style={{ marginTop: 6, textAlign: 'center' }}>{v.sub}</Txt> : null}
      </View>
    );
    case 'rhythm': return null;
  }
}
void FLAT_ORDER; void SHARP_ORDER; void majorKeySignature; void DISCIPLINE_INFO;
