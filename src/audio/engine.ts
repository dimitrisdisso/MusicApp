/**
 * Native engine (iOS/Android) built on react-native-audio-api: a C++ audio graph with Web Audio
 * semantics, so the synth is shared with the web build. Mic capture uses the native AudioRecorder
 * (Oboe on Android, AVAudioEngine on iOS) delivering small PCM buffers straight into the shared MicPipeline.
 * Output and input run concurrently, so a backing track can play while a take is recorded.
 */
import { AudioContext, AudioRecorder, AudioManager, decodeAudioData } from 'react-native-audio-api';
import type { Engine, MicHandle, MicStatus } from './types';
import type { MicPipeline } from '@/dsp/pipeline';
import { BaseEngine } from './baseEngine';

class NativeEngine extends BaseEngine {
  private sessionConfigured = false;

  protected createContext() {
    return new AudioContext({ sampleRate: 44100, latencyHint: 'interactive' });
  }

  protected decodeAsset(asset: number, sampleRate: number) {
    return decodeAudioData(asset, sampleRate);
  }

  protected async configureSession() {
    if (this.sessionConfigured) return;
    this.sessionConfigured = true;
    // playAndRecord lets a backing track play while the mic is live; "default" mode keeps the
    // output at normal volume (measurement mode is quiet on some devices) and the speaker route.
    AudioManager.setSystemOptions({
      ios: { category: 'playAndRecord', mode: 'default', options: ['defaultToSpeaker', 'allowBluetoothA2DP'] },
    });
    await AudioManager.setAudioSessionActivity(true);
  }

  async micPermission(): Promise<MicStatus> {
    try {
      let st = await AudioManager.checkRecordingPermissions();
      if (st !== 'Granted') st = await AudioManager.requestRecordingPermissions();
      return st === 'Granted' ? 'granted' : 'denied';
    } catch {
      return 'unavailable';
    }
  }

  async startMic(pipeline: MicPipeline): Promise<MicHandle> {
    await this.configureSession();
    this.ensure();
    const SR = 44100;
    const recorder = new AudioRecorder();
    pipeline.reset();
    let first = true;
    const handle = { origin: performance.now(), async stop() {} } as { origin: number; stop(): Promise<void> };
    recorder.onAudioReady({ sampleRate: SR, bufferLength: 1024, channelCount: 1 }, ({ buffer, numFrames }) => {
      const data = buffer.getChannelData(0);
      if (first) {
        first = false;
        this.inputLatencyMs = recorder.inputLatency * 1000;
        handle.origin = performance.now() - (numFrames / buffer.sampleRate) * 1000 - this.inputLatencyMs;
      }
      pipeline.push(new Float32Array(data), buffer.sampleRate);
    });
    const res = await recorder.start();
    if ((res as any)?.status === 'error') throw new Error((res as any).message ?? 'Could not start the microphone');
    handle.stop = async () => {
      recorder.clearOnAudioReady();
      await recorder.stop();
    };
    return handle;
  }
}

let engine: Engine | null = null;
export const getEngine = (): Engine => (engine ??= new NativeEngine());
