import type { AudioEvent } from '@/audio/types';
import type { TapSession } from '@/exercises/types';

export interface BarPlan {
  kind: 'count' | 'demo' | 'user';
  round: number;
  startSec: number;
  bpm: number;
  barSec: number;
  clickOn: boolean;
}
export interface TapTimeline {
  audio: AudioEvent[];
  bars: BarPlan[];
  /** Expected hit times (sec from sequence start) for the player's scored bars. */
  expected: { sec: number; round: number; bar: number; beat: number }[];
  totalSec: number;
}

/** Lay out count-in, optional demo bars and scored bars for a tap session (pure; tested). */
export function buildTapTimeline(s: TapSession): TapTimeline {
  const audio: AudioEvent[] = [];
  const bars: BarPlan[] = [];
  const expected: TapTimeline['expected'] = [];
  const clickGain = 0.9;
  const addClicks = (t0: number, spb: number) => {
    for (let b = 0; b < s.beatsPerBar; b++) audio.push({ t: t0 + b * spb, dur: 0.05, voice: b === 0 ? 'accent' : 'click', gain: clickGain });
  };
  const addGuide = (t0: number, spb: number) => {
    for (const g of s.guide ?? []) for (const p of g.pattern) audio.push({ t: t0 + p * spb, dur: g.voice === 'tone' ? 0.22 : 0.05, voice: g.voice === 'tone' ? 'tone' : 'click', midi: g.midi ?? 67, gain: g.voice === 'tone' ? 0.55 : 0.8 });
  };
  const addDemo = (t0: number, spb: number) => {
    for (const p of s.user) audio.push({ t: t0 + p * spb, dur: 0.14, voice: 'tone', midi: 76, gain: 0.6 });
  };

  let t = 0;
  const bpm0 = s.bpm;
  // count-in: one bar of plain clicks at the first tempo
  {
    const spb = 60 / bpm0;
    bars.push({ kind: 'count', round: -1, startSec: t, bpm: bpm0, barSec: spb * s.beatsPerBar, clickOn: true });
    addClicks(t, spb);
    t += spb * s.beatsPerBar;
  }
  for (let r = 0; r < s.rounds; r++) {
    const bpm = bpm0 + r * (s.bpmStep ?? 0);
    const spb = 60 / bpm;
    const barSec = spb * s.beatsPerBar;
    if (s.echo) {
      for (let b = 0; b < s.bars; b++) {
        bars.push({ kind: 'demo', round: r, startSec: t, bpm, barSec, clickOn: true });
        addClicks(t, spb);
        addDemo(t, spb);
        addGuide(t, spb);
        t += barSec;
      }
    }
    for (let b = 0; b < s.bars; b++) {
      const silent = s.silentFromBar !== undefined && b >= s.silentFromBar;
      const clickOn = s.click !== false && !silent;
      bars.push({ kind: 'user', round: r, startSec: t, bpm, barSec, clickOn });
      if (clickOn) addClicks(t, spb);
      if (!silent) addGuide(t, spb);
      for (const p of s.user) expected.push({ sec: t + p * spb, round: r, bar: b, beat: p });
      t += barSec;
    }
  }
  return { audio, bars, expected, totalSec: t };
}
