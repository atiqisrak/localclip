import { cropWidth, dropFlatFaces, trackCrop, trackSplit } from '@/lib/engine/crop-tracker';
import type { CaptionStyle } from '@/lib/render/draw';
import type { Clip, FaceSample } from '@/lib/types';
import { getBackend } from '@/lib/backend';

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
  const backend = await getBackend();
  const t0 = performance.now();
  let samples: FaceSample[] = [];
  try {
    samples = await backend.sampleFaces(file, clip.start, clip.end, (f) => onProgress(f * 0.15));
  } catch (err) {
    // no face model (offline first run): centered crop
    console.warn('[faces] sampling failed, using a centered crop', err);
  }
  if (settings.layout === 'split' && !samples.some((s) => s.faces.length >= 2)) {
    console.warn('[faces] split layout needs 2 faces; none of', samples.length, 'samples had them, using single crop');
  }
  const t1 = performance.now();
  const crop = buildCrop(samples, clip, vw, vh, settings.layout, settings.locks[clipKey(clip)]);

  const blob = await backend.encodeClip(
    file,
    {
      start: clip.start,
      end: clip.end,
      words: clip.words,
      style: settings.style,
      width: settings.res === '720' ? 720 : 1080,
      crop,
    },
    (f) => onProgress(0.15 + f * 0.85),
    signal,
  );
  // Benchmark line for DESKTOP-PLAN.md D4 (web vs desktop export speed).
  const dur = clip.end - clip.start;
  const t2 = performance.now();
  console.info(
    `[export-bench] backend=${backend.kind} res=${settings.res} clip=${dur.toFixed(1)}s ` +
      `faces=${((t1 - t0) / 1000).toFixed(1)}s encode=${((t2 - t1) / 1000).toFixed(1)}s ` +
      `realtime=${(dur / ((t2 - t0) / 1000)).toFixed(2)}x`,
  );
  return blob;
}
