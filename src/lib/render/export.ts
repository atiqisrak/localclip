import { cropWidth, dropFlatFaces, trackCrop, trackSplit } from '@/lib/engine/crop-tracker';
import type { CaptionStyle } from '@/lib/render/draw';
import type { Clip, FaceSample } from '@/lib/types';
import type { RenderMessage, RenderRequest } from '@/workers/render.worker';

export const CROP_FPS = 30;

export interface ExportSettings {
  style: CaptionStyle;
  layout: 'auto' | 'split';
  res: '1080' | '720';
  /** user-locked speaker per clip (see clipKey): x as a fraction of source width */
  locks: Record<string, number>;
}

export const defaultSettings: ExportSettings = { style: 'hormozi', layout: 'auto', res: '1080', locks: {} };

export const clipKey = (c: Pick<Clip, 'start' | 'end'>) => `${c.start}-${c.end}`;

/** Crop curves for a clip from face samples (times relative to clip start). */
export function buildCrop(
  samples: FaceSample[],
  clip: Clip,
  vw: number,
  vh: number,
  layout: 'auto' | 'split',
  lockX?: number | null,
) {
  const shifted = dropFlatFaces(samples.map((s) => ({ ...s, t: s.t - clip.start })));
  const o = {
    videoW: vw,
    videoH: vh,
    fps: CROP_FPS,
    duration: clip.end - clip.start,
    lockCx: lockX == null ? undefined : lockX * vw,
  };
  return {
    single: trackCrop(shifted, o),
    split: layout === 'split' ? trackSplit(shifted, o) : null,
    fps: CROP_FPS,
    cw: cropWidth(vw, vh),
  };
}

/** Render one clip to an MP4 entirely in a worker. Resolves with the file bytes. */
export async function renderClip(
  file: File,
  clip: Clip,
  vw: number,
  vh: number,
  settings: ExportSettings,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  let samples: FaceSample[] = [];
  try {
    const { sampleFaces } = await import('@/lib/face-sampler');
    samples = await sampleFaces(file, clip.start, clip.end, (f) => onProgress(f * 0.15));
  } catch {
    // no face model (offline first run): centered crop
  }
  const crop = buildCrop(samples, clip, vw, vh, settings.layout, settings.locks[clipKey(clip)]);

  return new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL('../../workers/render.worker.ts', import.meta.url), { type: 'module' });
    const onAbort = () => {
      worker.terminate();
      reject(new DOMException('Cancelled', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    const done = () => {
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
    };
    worker.onmessage = (e: MessageEvent<RenderMessage>) => {
      const m = e.data;
      if (m.type === 'progress') onProgress(0.15 + m.fraction * 0.85);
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
    const req: RenderRequest = {
      type: 'render',
      file,
      start: clip.start,
      end: clip.end,
      words: clip.words,
      style: settings.style,
      width: settings.res === '720' ? 720 : 1080,
      crop,
    };
    worker.postMessage(req);
  });
}
