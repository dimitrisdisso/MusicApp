/**
 * Web engine (browser preview + automated tests). Same synth, same MicPipeline
 * as native; only the I/O plumbing differs.
 */
import type { Engine, MicHandle, MicStatus, AudioEvent } from './types';
import type { MicPipeline } from '@/dsp/pipeline';
import { BaseEngine } from './baseEngine';
import { scheduleEvents } from './synth';
import { testing } from './testHooks';
import { startVirtualMic } from './virtualMic';
import { Asset } from 'expo-asset';

class WebEngine extends BaseEngine {
  protected createContext() {
    const AC = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext;
    return new AC({ latencyHint: 'interactive' });
  }
  protected configureSession() {}
  protected async decodeAsset(asset: number, _sampleRate: number) {
    const uri = Asset.fromModule(asset).uri;
    const data = await (await fetch(uri)).arrayBuffer();
    return this.ensure().decodeAudioData(data);
  }

  async micPermission(): Promise<MicStatus> {
    if (testing() && !(globalThis as any).__ETUDE_REAL_MIC__) return 'granted';
    if (!navigator.mediaDevices?.getUserMedia) return 'unavailable';
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
      return 'granted';
    } catch {
      return 'denied';
    }
  }

  async startMic(pipeline: MicPipeline): Promise<MicHandle> {
    if (testing() && !(globalThis as any).__ETUDE_REAL_MIC__) {
      pipeline.reset();
      return startVirtualMic(pipeline);
    }
    const c = this.ensure() as AudioContext;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } as MediaTrackConstraints,
    });
    const src = c.createMediaStreamSource(stream);
    const proc = c.createScriptProcessor(1024, 1, 1);
    const mute = c.createGain();
    mute.gain.value = 0;
    let first = true;
    pipeline.reset();
    this.inputLatencyMs = (c.baseLatency ?? 0) * 1000;
    const handle = {
      origin: performance.now(),
      async stop() {
        proc.onaudioprocess = null;
        try { src.disconnect(); proc.disconnect(); mute.disconnect(); } catch {}
        stream.getTracks().forEach((t) => t.stop());
      },
    };
    proc.onaudioprocess = (e) => {
      const data = e.inputBuffer.getChannelData(0);
      if (first) {
        first = false;
        handle.origin = performance.now() - (data.length / c.sampleRate) * 1000 - this.inputLatencyMs;
      }
      pipeline.push(new Float32Array(data), c.sampleRate);
    };
    src.connect(proc);
    proc.connect(mute);
    mute.connect(c.destination);
    return handle;
  }
}

let engine: Engine | null = null;
export const getEngine = (): Engine => {
  if (!engine) {
    engine = new WebEngine();
    if (testing()) {
      // Test seam: render events offline through the very same synth so tests can analyse the actual audio.
      (globalThis as any).__etude_render = async (events: AudioEvent[], seconds: number, sr = 44100) => {
        const oc = new OfflineAudioContext(1, Math.floor(seconds * sr), sr);
        const m = oc.createGain();
        m.connect(oc.destination);
        scheduleEvents(oc, m, events, 0);
        const buf = await oc.startRendering();
        return Array.from(buf.getChannelData(0));
      };
    }
  }
  return engine;
};
