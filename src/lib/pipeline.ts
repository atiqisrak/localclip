import { getBackend, type Backend } from '@/lib/backend';
import { WHISPER_RATE } from '@/lib/ingest';
import { collapseRepeats } from '@/lib/engine/dedupe';
import { computeEnergy, type EnergyEnvelope } from '@/lib/engine/energy';
import { findClips, scoreClip } from '@/lib/engine/hook-scorer';
import type { Clip, WordToken } from '@/lib/types';
import type { WhisperModel } from '@/workers/whisper.worker';

const plog = (h: { log: (s: string) => void }, m: string) => { console.info('[pipeline]', m); h.log(m); };
const pstep = (h: PipelineHooks, ...a: Parameters<PipelineHooks['step']>) => { console.info('[pipeline] step', ...a); h.step(...a); };

export type StepId = 'decode' | 'model' | 'transcribe' | 'score';
export type StepStatus = 'waiting' | 'active' | 'done' | 'error';

export interface Analysis {
  duration: number;
  width: number;
  height: number;
  words: WordToken[];
  clips: Clip[];
  energy: EnergyEnvelope;
}

export interface PipelineHooks {
  step(id: StepId, status: StepStatus, fraction?: number): void;
  log(line: string): void;
}

export class AbortError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'AbortError';
  }
}

async function transcribe(
  backend: Backend,
  audio: Float32Array,
  model: WhisperModel,
  hooks: PipelineHooks,
  signal: AbortSignal,
): Promise<WordToken[]> {
  let transcribing = false;
  try {
    return await backend.transcribe(audio, model, {
      model(fraction, file) {
        hooks.step('model', 'active', fraction);
        if (file) plog(hooks, `model-download-progress ${file.split('/').pop()} ${fraction.toFixed(2)}`);
      },
      chunk(index, total) {
        if (!transcribing) {
          transcribing = true;
          pstep(hooks, 'model', 'done', 1);
          hooks.step('transcribe', 'active', 0);
        }
        hooks.step('transcribe', 'active', index / total);
        plog(hooks, `transcribing chunk ${index}/${total}`);
      },
    }, signal);
  } catch (e) {
    throw signal.aborted ? new AbortError() : e;
  }
}

export async function analyze(
  file: File,
  model: WhisperModel,
  hooks: PipelineHooks,
  signal: AbortSignal,
): Promise<Analysis> {
  const backend = await getBackend();
  hooks.step('decode', 'active', 0);
  plog(hooks, `ingest ${file.name} (${(file.size / 1e6).toFixed(1)} MB) via ${backend.kind} backend`);
  const ing = await backend.decodeAudio(file, (f) => hooks.step('decode', 'active', f));
  if (signal.aborted) throw new AbortError();
  pstep(hooks, 'decode', 'done', 1);
  plog(hooks, `audio decoded ${ing.audio.length / WHISPER_RATE | 0} s`);

  // Energy first: the audio buffer is transferred to the worker afterwards.
  const energy = computeEnergy(ing.audio, WHISPER_RATE);
  const words = collapseRepeats(await transcribe(backend, ing.audio, model, hooks, signal));
  pstep(hooks, 'transcribe', 'done', 1);
  if (!words.length) throw new Error('No speech detected in this file.');

  hooks.step('score', 'active', 0.5);
  const duration = ing.duration || words[words.length - 1].end;
  let clips = findClips(words, energy, {
    minDur: Math.min(20, Math.max(3, duration * 0.4)),
    maxDur: Math.min(55, Math.max(8, duration)),
  });
  if (!clips.length) {
    const { score, breakdown } = scoreClip(words, energy);
    clips = [{ start: words[0].start, end: words[words.length - 1].end, score, breakdown, words }];
  }
  pstep(hooks, 'score', 'done', 1);
  plog(hooks, `${clips.length} clips scored`);
  return { duration, width: ing.videoWidth, height: ing.videoHeight, words, clips, energy };
}
