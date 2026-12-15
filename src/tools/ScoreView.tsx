import React, { useMemo, useState } from 'react';
import { View, LayoutChangeEvent } from 'react-native';
import Svg, { Line, Ellipse, Path, Rect, Text as SText, Circle, G, Polyline } from 'react-native-svg';
import { C, F } from '@/ui/theme';
import { Score, layoutScore, LNote } from '@/music/notation';

const L = 9; // staff line spacing
const SHARP_POS = [8, 5, 9, 6, 3, 7, 4];
const FLAT_POS = [4, 7, 3, 6, 2, 5, 1];

export function ScoreView({ score, color, current, selected, onNote, showTab = true, showStaff = true }: { score: Score; color: string; current?: number | null; selected?: number | null; onNote?: (i: number) => void; showTab?: boolean; showStaff?: boolean }) {
  const [w, setW] = useState(340);
  const clefW = 52 + Math.abs(score.keySig) * 9 + 22;
  const lay = useMemo(() => layoutScore(score, w, { clefWidth: clefW, systemHeight: (showStaff ? 110 : 20) + (showTab ? 84 : 0) }), [score, w, clefW, showTab, showStaff]);
  const sysH = (showStaff ? 110 : 20) + (showTab ? 84 : 0);
  const staffTop = (sy: number) => sy + 38; // y of the top line
  const yPos = (sy: number, pos: number) => staffTop(sy) + 4 * L - pos * (L / 2);
  const tabTop = (sy: number) => sy + (showStaff ? 118 : 24);
  const col = (n: LNote) => (n.index === current ? color : n.index === selected ? C.text : '#D9D5CC');

  const drawNote = (n: LNote, sy: number) => {
    const x = n.x, y = yPos(sy, n.pos), c = col(n);
    if (n.rest) {
      const ym = yPos(sy, 4);
      if (n.beats >= 4) return <Rect key={n.index} x={x - 6} y={yPos(sy, 6)} width={12} height={4.5} fill={c} />;
      if (n.beats >= 2) return <Rect key={n.index} x={x - 6} y={yPos(sy, 4) - 4.5} width={12} height={4.5} fill={c} />;
      if (n.beats >= 1) return <Polyline key={n.index} points={`${x - 2},${ym - 12} ${x + 3},${ym - 6} ${x - 3},${ym} ${x + 3},${ym + 6} ${x},${ym + 11}`} stroke={c} strokeWidth={2} fill="none" strokeLinejoin="round" />;
      return <G key={n.index}><Path d={`M${x + 2},${ym - 8} L${x - 2},${ym + 8}`} stroke={c} strokeWidth={1.8} /><Circle cx={x - 1.5} cy={ym - 6} r={2.2} fill={c} /></G>;
    }
    const stemX = n.stemUp ? x + 4.8 : x - 4.8;
    const grp = n.beamGroup !== null ? lay.beamGroups[n.beamGroup] : null;
    let stemEnd = n.stemUp ? y - 29 : y + 29;
    if (grp) { // beamed groups share a flat beam at the extreme stem end
      const ys = grp.notes.map((i) => yPos(sy, lay.notes[i].pos));
      stemEnd = n.stemUp ? Math.min(...ys) - 29 : Math.max(...ys) + 29;
    }
    return (
      <G key={n.index}>
        {n.ledgers.map((p) => <Line key={p} x1={x - 9} x2={x + 9} y1={yPos(sy, p)} y2={yPos(sy, p)} stroke="#8a8578" strokeWidth={1} />)}
        {n.acc !== null && <SText x={x - 15} y={y + 4} fontSize={14} fill={c} fontFamily={F.sans}>{n.acc === 1 ? '♯' : n.acc === -1 ? '♭' : '♮'}</SText>}
        <Ellipse cx={x} cy={y} rx={5.4} ry={3.9} rotation={-20} origin={`${x}, ${y}`} fill={n.filled ? c : C.bg} stroke={c} strokeWidth={1.4} />
        {n.hasStem && <Line x1={stemX} x2={stemX} y1={y} y2={stemEnd} stroke={c} strokeWidth={1.3} />}
        {n.flags > 0 && !grp && Array.from({ length: n.flags }, (_, f) => <Path key={f} d={n.stemUp ? `M${stemX},${stemEnd + f * 5} q7,5 6,13` : `M${stemX},${stemEnd - f * 5} q7,-5 6,-13`} stroke={c} strokeWidth={1.6} fill="none" />)}
        {n.dots > 0 && <Circle cx={x + 9} cy={y + (n.pos % 2 === 0 ? -2.5 : 0)} r={1.5} fill={c} />}
      </G>
    );
  };

  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
      <Svg width={w} height={lay.systems.length * sysH + 10} viewBox={`0 0 ${w} ${lay.systems.length * sysH + 10}`}>
        {lay.systems.map((sys) => {
          const sy = sys.index * sysH;
          const last = sys.measures[sys.measures.length - 1];
          const right = last.x + last.width;
          return (
            <G key={sys.index}>
              {showStaff && (
                <>
                  {[0, 1, 2, 3, 4].map((k) => <Line key={k} x1={0} x2={right} y1={staffTop(sy) + k * L} y2={staffTop(sy) + k * L} stroke="#6b6a63" strokeWidth={1} />)}
                  {/* stylised treble clef */}
                  <Path d={`M16,${yPos(sy, -3)} L16,${yPos(sy, 11)} M16,${yPos(sy, 11)} C 24,${yPos(sy, 11)} 24,${yPos(sy, 8)} 16,${yPos(sy, 6)} C 6,${yPos(sy, 3)} 10,${yPos(sy, -0.5)} 18,${yPos(sy, 0.5)} C 26,${yPos(sy, 2)} 22,${yPos(sy, 5.5)} 15,${yPos(sy, 4.5)} C 10,${yPos(sy, 3.5)} 12,${yPos(sy, 1.5)} 15,${yPos(sy, 2)}`} stroke={C.text} strokeWidth={1.8} fill="none" strokeLinecap="round" />
                  <Circle cx={13} cy={yPos(sy, -3.5)} r={2.2} fill={C.text} />
                  {Array.from({ length: Math.abs(score.keySig) }, (_, k) => <SText key={k} x={36 + k * 9} y={yPos(sy, (score.keySig > 0 ? SHARP_POS : FLAT_POS)[k]) + 5} fontSize={15} fill={C.text} fontFamily={F.sans}>{score.keySig > 0 ? '♯' : '♭'}</SText>)}
                  {sys.index === 0 && <>
                    <SText x={clefW - 16} y={staffTop(sy) + 16} fontSize={19} fill={C.text} fontFamily={F.sansSemi} textAnchor="middle">{score.beatsPerBar}</SText>
                    <SText x={clefW - 16} y={staffTop(sy) + 34} fontSize={19} fill={C.text} fontFamily={F.sansSemi} textAnchor="middle">4</SText>
                  </>}
                  <Line x1={0} x2={0} y1={staffTop(sy)} y2={staffTop(sy) + 4 * L} stroke="#6b6a63" />
                </>
              )}
              {showTab && (
                <>
                  <SText x={4} y={tabTop(sy) + 22} fontSize={13} fill={C.textDim} fontFamily={F.sansSemi}>T</SText>
                  <SText x={4} y={tabTop(sy) + 35} fontSize={13} fill={C.textDim} fontFamily={F.sansSemi}>A</SText>
                  <SText x={4} y={tabTop(sy) + 48} fontSize={13} fill={C.textDim} fontFamily={F.sansSemi}>B</SText>
                  {[0, 1, 2, 3, 4, 5].map((k) => <Line key={k} x1={0} x2={right} y1={tabTop(sy) + k * 10} y2={tabTop(sy) + k * 10} stroke="#6b6a63" strokeWidth={1} />)}
                </>
              )}
              {sys.measures.map((m) => (
                <G key={m.index}>
                  {showStaff && <Line x1={m.x + m.width} x2={m.x + m.width} y1={staffTop(sy)} y2={staffTop(sy) + 4 * L} stroke="#6b6a63" />}
                  {showTab && <Line x1={m.x + m.width} x2={m.x + m.width} y1={tabTop(sy)} y2={tabTop(sy) + 50} stroke="#6b6a63" />}
                  {m.notes.map((i) => {
                    const n = lay.notes[i];
                    return (
                      <G key={i}>
                        {n.chord && <SText x={n.x - 6} y={staffTop(sy) - 12} fontSize={12} fill={C.textDim} fontFamily={F.monoMed}>{n.chord}</SText>}
                        {showStaff && drawNote(n, sy)}
                        {showTab && n.fret !== undefined && n.string !== undefined && (
                          <G>
                            <Rect x={n.x - 7} y={tabTop(sy) + (5 - n.string) * 10 - 7} width={14} height={14} fill={C.bg} />
                            <SText x={n.x} y={tabTop(sy) + (5 - n.string) * 10 + 4} fontSize={12} textAnchor="middle" fill={col(n)} fontFamily={F.monoMed}>{n.fret}</SText>
                          </G>
                        )}
                        {onNote && <Rect testID={`note-${i}`} x={n.x - 12} y={sy} width={24} height={sysH} fill="transparent" onPress={() => onNote(i)} />}
                      </G>
                    );
                  })}
                </G>
              ))}
              {showStaff && lay.beamGroups.filter((g) => sys.measures.some((m) => m.notes.includes(g.notes[0]))).map((g) => {
                const ns = g.notes.map((i) => lay.notes[i]);
                const up = ns[0].stemUp;
                const ys = ns.map((n) => yPos(sy, n.pos));
                const end = up ? Math.min(...ys) - 29 : Math.max(...ys) + 29;
                const x1 = ns[0].x + (up ? 4.8 : -4.8), x2 = ns[ns.length - 1].x + (up ? 4.8 : -4.8);
                const lines = Math.max(...ns.map((n) => n.flags));
                return <G key={g.id}>{Array.from({ length: lines }, (_, k) => <Line key={k} x1={x1} x2={x2} y1={end + (up ? 1 : -1) * k * 5} y2={end + (up ? 1 : -1) * k * 5} stroke={col(ns[0])} strokeWidth={3.2} />)}</G>;
              })}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
