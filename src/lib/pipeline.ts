import { ingestFile, WHISPER_RATE } from '@/lib/ingest';
import { collapseRepeats } from '@/lib/engine/dedupe';
import { computeEnergy, type EnergyEnvelope } from '@/lib/engine/energy';
import { findClips, scoreClip } from '@/lib/engine/hook-scorer';
import type { Clip, WorkerMessage, WordToken } from '@/lib/types';
import type { WhisperModel, WhisperRequest } from '@/workers/whisper.worker';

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

function transcribe(
  audio: Float32Array,
  model: WhisperModel,
  hooks: PipelineHooks,
  signal: AbortSignal,
): Promise<WordToken[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/whisper.worker.ts', import.meta.url), { type: 'module' });
    const files = new Map<string, number>();
    let transcribing = false;
    const stop = () => worker.terminate();
    const onAbort = () => {
      stop();
      reject(new AbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    const finish = () => signal.removeEventListener('abort', onAbort);

    worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
      const m = e.data;
      if (m.type === 'model-download-progress') {
        files.set(m.file, m.progress);
        const vals = [...files.values()];
        hooks.step('model', 'active', vals.reduce((a, b) => a + b, 0) / vals.length);
        plog(hooks, `model-download-progress ${m.file.split('/').pop()} ${m.progress.toFixed(2)}`);
      } else if (m.type === 'transcribing-chunk') {
        if (!transcribing) {
          transcribing = true;
          pstep(hooks, 'model', 'done', 1);
          hooks.step('transcribe', 'active', 0);
        }
        hooks.step('transcribe', 'active', m.index / m.total);
        plog(hooks, `transcribing chunk ${m.index}/${m.total}`);
      } else if (m.type === 'done') {
        finish();
        stop();
        resolve(m.words);
      } else if (m.type === 'error') {
        finish();
        stop();
        reject(new Error(m.message));
      }
    };
    worker.onerror = (e) => {
      finish();
      stop();
      reject(new Error(e.message || 'Worker failed to start'));
    };

    hooks.step('model', 'active', 0);
    const req: WhisperRequest = { type: 'transcribe', audio, model };
    worker.postMessage(req, [audio.buffer]);
  });
}

export async function analyze(
  file: File,
  model: WhisperModel,
  hooks: PipelineHooks,
  signal: AbortSignal,
): Promise<Analysis> {
  hooks.step('decode', 'active', 0);
  plog(hooks, `ingest ${file.name} (${(file.size / 1e6).toFixed(1)} MB)`);
  const ing = await ingestFile(file, (f) => hooks.step('decode', 'active', f));
  if (signal.aborted) throw new AbortError();
  pstep(hooks, 'decode', 'done', 1);
  plog(hooks, `audio decoded ${ing.audio.length / WHISPER_RATE | 0} s`);

  // Energy first: the audio buffer is transferred to the worker afterwards.
  const energy = computeEnergy(ing.audio, WHISPER_RATE);
  const words = collapseRepeats(await transcribe(ing.audio, model, hooks, signal));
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
