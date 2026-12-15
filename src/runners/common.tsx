import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { getEngine } from '@/audio/engine';
import type { MicHandle } from '@/audio/types';
import { MicPipeline, Frame, PipelineOptions } from '@/dsp/pipeline';
import type { Session, ExerciseDef } from '@/exercises/types';

export interface RunResult {
  score: number;
  durationSec: number;
  detail?: Record<string, unknown>;
  notes?: string[]; // human-readable takeaways for the result screen
  /** Audio was too uncertain to judge: nothing is scored or saved; the learner may retry. */
  inconclusive?: boolean;
}

export interface RunnerProps<S extends Session = Session> {
  ex: ExerciseDef;
  session: S;
  color: string;
  micOffsetMs: number;
  a4: number;
  onDone: (r: RunResult) => void;
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Opens the mic into a MicPipeline and keeps recent frames in a ref (perf-time stamped). */
export function useMic(opts: PipelineOptions, enabled = true) {
  const frames = useRef<Frame[]>([]);
  const onsets = useRef<number[]>([]);
  const handle = useRef<MicHandle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const optsRef = useRef(opts);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const pipe = new MicPipeline(optsRef.current);
    pipe.onFrame = (f) => {
      const h = handle.current;
      frames.current.push({ ...f, t: f.t + (h?.origin ?? 0) });
      if (frames.current.length > 4000) frames.current.splice(0, 1000);
    };
    pipe.onOnset = (t) => {
      const h = handle.current;
      onsets.current.push(t + (h?.origin ?? 0));
    };
    (async () => {
      try {
        const eng = getEngine();
        await eng.prepare();
        const h = await eng.startMic(pipe);
        if (!alive) { await h.stop(); return; }
        handle.current = h;
        setStarted(true);
      } catch (e: any) {
        setError(String(e?.message ?? e));
      }
    })();
    return () => {
      alive = false;
      handle.current?.stop().catch(() => {});
      handle.current = null;
    };
  }, [enabled]);

  return { frames, onsets, started, error };
}

/** Re-render at ~fps while mounted; returns perf-now. */
export function useTicker(fps = 20, active = true) {
  const [t, setT] = useState(now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setT(now()), 1000 / fps);
    return () => clearInterval(id);
  }, [fps, active]);
  return t;
}

export const Spacer = ({ h = 16 }: { h?: number }) => <View style={{ height: h }} />;
