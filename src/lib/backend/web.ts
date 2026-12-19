import { ingestFile } from '@/lib/ingest';
import type { WorkerMessage, WordToken } from '@/lib/types';
import type { WhisperRequest } from '@/workers/whisper.worker';
import type { RenderMessage, RenderRequest } from '@/workers/render.worker';
import type { Backend } from './types';

const abortError = () => new DOMException('Cancelled', 'AbortError');

/** Browser backend: mediabunny, transformers.js Whisper and MediaPipe, all in workers. */
export const webBackend: Backend = {
  kind: 'web',

  decodeAudio: (src, onProgress) => ingestFile(src, onProgress),

  transcribe(audio, model, ev, signal) {
    return new Promise<WordToken[]>((resolve, reject) => {
      const worker = new Worker(new URL('../../workers/whisper.worker.ts', import.meta.url), { type: 'module' });
      const onAbort = () => {
        worker.terminate();
        reject(abortError());
      };
      signal.addEventListener('abort', onAbort, { once: true });
      const finish = () => {
        signal.removeEventListener('abort', onAbort);
        worker.terminate();
      };
      const files = new Map<string, number>();

      worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
        const m = e.data;
        if (m.type === 'model-download-progress') {
          files.set(m.file, m.progress);
          const vals = [...files.values()];
          ev.model(vals.reduce((a, b) => a + b, 0) / vals.length, m.file);
        } else if (m.type === 'transcribing-chunk') {
          ev.chunk(m.index, m.total);
        } else if (m.type === 'done') {
          finish();
          resolve(m.words);
        } else if (m.type === 'error') {
          finish();
          reject(new Error(m.message));
        }
      };
      worker.onerror = (e) => {
        finish();
        reject(new Error(e.message || 'Worker failed to start'));
      };

      ev.model(0);
      const req: WhisperRequest = { type: 'transcribe', audio, model };
      worker.postMessage(req, [audio.buffer]);
    });
  },

  async sampleFaces(src, start, end, onProgress) {
    const { sampleFaces } = await import('@/lib/face-sampler');
    return sampleFaces(src, start, end, onProgress);
  },

  encodeClip(src, req, onProgress, signal) {
    return new Promise<Blob>((resolve, reject) => {
      const worker = new Worker(new URL('../../workers/render.worker.ts', import.meta.url), { type: 'module' });
      const onAbort = () => {
        worker.terminate();
        reject(abortError());
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      const done = () => {
        signal?.removeEventListener('abort', onAbort);
        worker.terminate();
      };
      worker.onmessage = (e: MessageEvent<RenderMessage>) => {
        const m = e.data;
        if (m.type === 'progress') onProgress(m.fraction);
        else if (m.type === 'done') {
          done();
          resolve(new Blob([m.buffer], { type: 'video/mp4' }));
        } else {
          done();
          reject(new Error(m.message));
        }
      };
      worker.onerror = (e) => {
        done();
        reject(new Error(e.message || 'Render worker failed'));
      };
      const msg: RenderRequest = { type: 'render', file: src, ...req };
      worker.postMessage(msg);
    });
  },
};
