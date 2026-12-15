/**
 * Reliability layer: decides whether the audio we heard is good enough to judge.
 * Nothing in the app awards points for audio that fails these checks.
 */
import type { Frame } from './pipeline';
import { median } from './analysis';

export type Reason = 'ok' | 'silent' | 'quiet' | 'unclear' | 'unstable' | 'short';

export interface Assessment {
  reliable: boolean;
  reason: Reason;
  /** Short message safe to show the player. */
  message: string;
  voicedRatio: number; // frames with a confident pitch / frames above the noise gate
  activeRatio: number; // frames with signal / all frames
  meanConf: number;
  octaveJumps: number;
}

const MESSAGES: Record<Reason, string> = {
  ok: '',
  silent: 'I didn’t hear anything — check the mic and try again.',
  quiet: 'That was too quiet to judge reliably — move closer or sing/play a little louder.',
  unclear: 'I couldn’t lock onto a clear pitch (background noise, breathy tone or a muted note) — nothing was scored. Try again.',
  unstable: 'The pitch jumped around too much to read reliably — nothing was scored. Try again, a little steadier.',
  short: 'The note was too short to judge — hold it a little longer.',
};

export interface AssessOptions {
  minFrames?: number;
  minActive?: number; // fraction of frames that must carry signal
  minVoiced?: number; // of active frames, fraction with confident pitch
  minConf?: number;
  maxJumps?: number; // fraction of voiced frames > 5 semitones from the median
  quietRms?: number;
  octaveAgnostic?: boolean;
}

export function assessWindow(frames: Frame[], o: AssessOptions = {}): Assessment {
  const minFrames = o.minFrames ?? 6;
  const mk = (reason: Reason, extra: Partial<Assessment> = {}): Assessment => ({
    reliable: reason === 'ok', reason, message: MESSAGES[reason], voicedRatio: 0, activeRatio: 0, meanConf: 0, octaveJumps: 0, ...extra,
  });
  if (frames.length < minFrames) return mk('short');
  const active = frames.filter((f) => f.rms > (o.quietRms ?? 0.0025));
  const activeRatio = active.length / frames.length;
  if (activeRatio < (o.minActive ?? 0.35)) {
    const peak = Math.max(...frames.map((f) => f.rms));
    return mk(peak < 0.003 ? 'silent' : 'quiet', { activeRatio });
  }
  const voiced = frames.filter((f) => f.midi !== null);
  const voicedRatio = voiced.length / Math.max(1, active.length);
  const meanConf = voiced.length ? voiced.reduce((a, f) => a + (f.conf ?? f.clarity), 0) / voiced.length : 0;
  if (voicedRatio < (o.minVoiced ?? 0.5) || meanConf < (o.minConf ?? 0.8)) return mk('unclear', { activeRatio, voicedRatio, meanConf });
  const med = median(voiced.map((f) => f.midi!));
  const jumps = voiced.filter((f) => {
    let d = Math.abs(f.midi! - med);
    if (o.octaveAgnostic) d = Math.min(d % 12, 12 - (d % 12));
    return d > 5;
  }).length / voiced.length;
  if (jumps > (o.maxJumps ?? 0.25)) return mk('unstable', { activeRatio, voicedRatio, meanConf, octaveJumps: jumps });
  return mk('ok', { activeRatio, voicedRatio, meanConf, octaveJumps: jumps });
}
