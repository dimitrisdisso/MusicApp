import type { AudioEvent, Engine, PlayHandle } from './types';

export interface BeatMark {
  t: number; // seconds from chunk start
  /** Free-form payload delivered to onMark at the moment the mark is audible. */
  data: any;
}
export interface Chunk {
  events: AudioEvent[];
  length: number; // seconds this chunk occupies
  marks?: BeatMark[];
}

/**
 * Look-ahead scheduler (the "two clocks" pattern): a coarse JS timer wakes every ~25 ms and
 * schedules everything that falls in the next ~150 ms onto the sample-accurate audio clock.
 * JS jitter therefore never reaches the audio. The provider is called lazily per chunk (e.g. one bar),
 * so parameters it reads (tempo, pattern, accents) can change while running and take effect at the next chunk.
 */
export class Sequencer {
  private timer: ReturnType<typeof setInterval> | null = null;
  private next = 0;
  private index = 0;
  private handles: PlayHandle[] = [];
  private uiTimers = new Set<ReturnType<typeof setTimeout>>();
  running = false;
  /** audio-clock time at which chunk 0 started */
  startedAt = 0;

  constructor(
    private engine: Pick<Engine, 'clock' | 'playAt' | 'clockToPerf'>,
    private provider: (index: number) => Chunk,
    private o: { lookahead?: number; tickMs?: number; onMark?: (data: any, perfTime: number) => void; leadSec?: number; now?: () => number } = {},
  ) {}

  start(atClock?: number) {
    if (this.running) return;
    this.running = true;
    this.index = 0;
    this.next = atClock ?? this.engine.clock() + (this.o.leadSec ?? 0.08);
    this.startedAt = this.next;
    this.pump();
    this.timer = setInterval(() => this.pump(), this.o.tickMs ?? 25);
  }

  /** Audio-clock position of the next chunk boundary. */
  get nextBoundary() { return this.next; }
  get chunksScheduled() { return this.index; }

  private pump() {
    const horizon = this.engine.clock() + (this.o.lookahead ?? 0.15);
    let guard = 0;
    while (this.running && this.next < horizon && guard++ < 16) {
      const chunk = this.provider(this.index++);
      if (chunk.events.length) this.handles.push(this.engine.playAt(chunk.events, this.next));
      if (this.handles.length > 64) this.handles.splice(0, this.handles.length - 64);
      for (const m of chunk.marks ?? []) {
        const perf = this.engine.clockToPerf(this.next + m.t);
        const delay = Math.max(0, perf - (this.o.now ? this.o.now() : performance.now()));
        const id = setTimeout(() => { this.uiTimers.delete(id); this.o.onMark?.(m.data, perf); }, delay);
        this.uiTimers.add(id);
      }
      this.next += Math.max(0.01, chunk.length);
    }
  }

  stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.handles.forEach((h) => h.stop());
    this.handles = [];
    this.uiTimers.forEach((t) => clearTimeout(t));
    this.uiTimers.clear();
  }
}
