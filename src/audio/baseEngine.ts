import type { AudioEvent, Engine, Latency, MicHandle, MicStatus, PcmHandle, PlayHandle } from './types';
import type { MicPipeline } from '@/dsp/pipeline';
import { scheduleEvents } from './synth';
import { loadBanks } from './samples';

/**
 * Everything that is identical between native (react-native-audio-api) and the browser:
 * scheduling, PCM playback and clock mapping. Subclasses supply the context and microphone I/O.
 */
export abstract class BaseEngine implements Engine {
  protected ctx: any = null;
  protected master: any = null;
  private live = new Set<() => void>();
  protected inputLatencyMs = 0;

  protected abstract createContext(): any;
  protected abstract configureSession(): void | Promise<void>;
  /** Decode a bundled audio asset (require()d module) to an AudioBuffer. */
  protected abstract decodeAsset(asset: number, sampleRate: number): Promise<any>;
  abstract micPermission(): Promise<MicStatus>;
  abstract startMic(pipeline: MicPipeline): Promise<MicHandle>;

  protected ensure(): any {
    if (!this.ctx) {
      this.ctx = this.createContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  async prepare() {
    await this.configureSession();
    const c = this.ensure();
    if (c.state !== 'running') await c.resume();
    await loadBanks(c, (a, sr) => this.decodeAsset(a, sr));
  }

  clock() { return this.ensure().currentTime as number; }

  latency(): Latency {
    const c = this.ensure();
    return { outputMs: ((c.outputLatency ?? c.baseLatency ?? 0) as number) * 1000, inputMs: this.inputLatencyMs };
  }

  clockToPerf(sec: number) {
    const c = this.ensure();
    return performance.now() + (sec - c.currentTime) * 1000 + this.latency().outputMs;
  }

  playAt(events: AudioEvent[], atSec: number): PlayHandle {
    const c = this.ensure();
    const at = Math.max(atSec, c.currentTime + 0.005);
    const stoppers = scheduleEvents(c, this.master, events, at);
    const stop = () => stoppers.forEach((s) => s());
    this.live.add(stop);
    return { startPerf: this.clockToPerf(at), stop };
  }

  play(events: AudioEvent[], leadMs = 80): PlayHandle {
    return this.playAt(events, this.ensure().currentTime + leadMs / 1000);
  }

  playPcm(pcm: Float32Array, sampleRate: number, o: { offsetSec?: number; gain?: number; leadMs?: number } = {}): PcmHandle {
    const c = this.ensure();
    const buf = c.createBuffer(1, pcm.length, sampleRate);
    buf.copyToChannel(pcm, 0);
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.value = o.gain ?? 1;
    src.connect(g);
    g.connect(this.master);
    const at = c.currentTime + (o.leadMs ?? 40) / 1000;
    const offset = Math.max(0, Math.min(o.offsetSec ?? 0, pcm.length / sampleRate));
    let resolve!: () => void;
    const ended = new Promise<void>((r) => (resolve = r));
    let done = false;
    const finish = () => { if (!done) { done = true; this.live.delete(stop); resolve(); } };
    src.onended = finish;
    src.start(at, offset);
    const timer = setTimeout(finish, ((pcm.length / sampleRate - offset) * 1000) + (o.leadMs ?? 40) + 500);
    const stop = () => { try { src.stop(); } catch {} clearTimeout(timer); finish(); };
    this.live.add(stop);
    return { startPerf: this.clockToPerf(at), stop, ended };
  }

  stopAll() {
    const all = [...this.live];
    this.live.clear();
    all.forEach((s) => s());
  }
}
