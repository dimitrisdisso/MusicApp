import type { MicPipeline } from '@/dsp/pipeline';

export type DrumVoice = 'kick' | 'snare' | 'hat' | 'openhat' | 'clap' | 'tom' | 'rim' | 'ride';
export type Voice = 'tone' | 'pluck' | 'click' | 'accent' | 'glide' | 'soft' | 'piano' | 'bass' | 'pad' | 'organ' | DrumVoice;

/** One scheduled sound. `t`/`dur` are seconds relative to the start of the sequence. */
export interface AudioEvent {
  t: number;
  dur: number;
  voice: Voice;
  midi?: number;
  toMidi?: number; // glide end
  gain?: number;
}

export interface PlayHandle {
  /** performance.now() at which sequence time 0 is expected to sound. */
  startPerf: number;
  stop(): void;
}

export interface MicHandle {
  /** performance.now() corresponding to frame time 0 of the pipeline. */
  readonly origin: number;
  stop(): Promise<void>;
}

export type MicStatus = 'granted' | 'denied' | 'unavailable';

export interface PcmHandle {
  /** performance.now() at which sample 0 of the (offset) buffer is expected to be heard. */
  startPerf: number;
  stop(): void;
  /** Resolves when playback ends naturally or via stop(). */
  ended: Promise<void>;
}

export interface Latency { outputMs: number; inputMs: number }

export interface Engine {
  /** Unlocks/initialises output. Must be called from a user gesture on web. */
  prepare(): Promise<void>;
  /** Audio hardware clock in seconds (never drifts against what the listener hears). */
  clock(): number;
  /** performance.now() corresponding to audio-clock time `sec`. */
  clockToPerf(sec: number): number;
  play(events: AudioEvent[], leadMs?: number): PlayHandle;
  /** Schedule events so that sequence time 0 lands exactly at audio-clock time `atSec`. */
  playAt(events: AudioEvent[], atSec: number): PlayHandle;
  /** Play recorded/generated PCM. */
  playPcm(pcm: Float32Array, sampleRate: number, o?: { offsetSec?: number; gain?: number; leadMs?: number }): PcmHandle;
  stopAll(): void;
  latency(): Latency;
  micPermission(): Promise<MicStatus>;
  startMic(pipeline: MicPipeline): Promise<MicHandle>;
}
