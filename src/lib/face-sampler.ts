import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { FaceDetector, FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { FaceBox, FaceSample } from '@/lib/types';

import { isDesktop } from '@/lib/backend/env';

// Desktop: bundled by scripts/desktop-assets.mjs (offline). Web: CDN.
const LOCAL = isDesktop();
const WASM_BASE = LOCAL ? '/mediapipe/wasm' : 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm';
const MODELS = 'https://storage.googleapis.com/mediapipe-models';
const LANDMARKER_URL = LOCAL
  ? '/mediapipe/face_landmarker.task'
  : `${MODELS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`;
const DETECTOR_URL = LOCAL
  ? '/mediapipe/blaze_face_short_range.tflite'
  : `${MODELS}/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite`;

/** Frames are downscaled before detection; results are mapped back to source pixels. */
const DETECT_W = 1280;
export const FACE_FPS = 5;

type Detect = (canvas: HTMLCanvasElement, tMs: number) => FaceBox[];

/**
 * Landmarker first (gives mouth movement for active-speaker choice); falls back to the
 * plain BlazeFace detector, which only gives boxes.
 */
async function createDetect(srcW: number, srcH: number): Promise<{ detect: Detect; close: () => void }> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
  try {
    const lm = await FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: LANDMARKER_URL },
      // IMAGE mode: we feed overlapping tiles, so video tracking state would be meaningless.
      runningMode: 'IMAGE',
      numFaces: 3,
      outputFaceBlendshapes: true,
      minFaceDetectionConfidence: 0.3,
      minFacePresenceConfidence: 0.3,
    });
    const tile = document.createElement('canvas');
    const tctx = tile.getContext('2d', { willReadFrequently: true })!;
    /** luma std-dev of a box in the current tile (flat cartoon faces score low). */
    const lumaStd = (x: number, y: number, w: number, h: number): number | undefined => {
      const X = Math.max(0, Math.floor(x)), Y = Math.max(0, Math.floor(y));
      const W = Math.min(tile.width - X, Math.ceil(w)), H = Math.min(tile.height - Y, Math.ceil(h));
      if (W < 4 || H < 4) return undefined;
      const d = tctx.getImageData(X, Y, W, H).data;
      let n = 0, s = 0, s2 = 0;
      for (let i = 0; i < d.length; i += 8) {
        const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        n++; s += l; s2 += l * l;
      }
      return Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2));
    };
    return {
      close: () => lm.close(),
      // The face model sees a small fixed-size input, so small/turned faces in a wide frame vanish.
      // Run it on overlapping square tiles (faces fill more of the input) and merge duplicates.
      detect: (canvas) => {
        const W = canvas.width, H = canvas.height;
        const side = Math.min(W, Math.round(H * 0.75));
        const stride = Math.round(side * 0.85);
        const xs: number[] = [];
        for (let x = 0; ; x += stride) {
          xs.push(Math.min(x, W - side));
          if (x + side >= W) break;
        }
        tile.width = tile.height = side;
        const sx = srcW / W, sy = srcH / H;
        const found: FaceBox[] = [];
        for (const xo of xs) {
          tctx.drawImage(canvas, xo, 0, side, side, 0, 0, side, side);
          const r = lm.detect(tile);
          r.faceLandmarks.forEach((pts, i) => {
            let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
            for (const p of pts) {
              if (p.x < x0) x0 = p.x;
              if (p.x > x1) x1 = p.x;
              if (p.y < y0) y0 = p.y;
              if (p.y > y1) y1 = p.y;
            }
            const jaw = r.faceBlendshapes?.[i]?.categories.find((c) => c.categoryName === 'jawOpen')?.score;
            const tex = lumaStd(x0 * side, y0 * side, (x1 - x0) * side, (y1 - y0) * side);
            found.push({ x: (x0 * side + xo) * sx, y: y0 * side * sy, width: (x1 - x0) * side * sx, height: (y1 - y0) * side * sy, jaw, tex });
          });
        }
        // Overlapping tiles report the same face twice: keep the larger, drop near-coincident ones.
        const kept: FaceBox[] = [];
        for (const f of [...found].sort((a, b) => b.width - a.width)) {
          const cx = f.x + f.width / 2;
          if (!kept.some((k) => Math.abs(k.x + k.width / 2 - cx) < k.width * 0.5)) kept.push(f);
        }
        return kept;
      },
    };
  } catch (err) {
    console.warn('[faces] landmarker unavailable, falling back to detector (no speaker switching)', err);
    const fd = await FaceDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: DETECTOR_URL },
      runningMode: 'VIDEO',
      minDetectionConfidence: 0.5,
    });
    const scale = srcW / DETECT_W;
    return {
      close: () => fd.close(),
      detect: (canvas, tMs) =>
        fd.detectForVideo(canvas, tMs).detections.flatMap((d) =>
          d.boundingBox
            ? [{ x: d.boundingBox.originX * scale, y: d.boundingBox.originY * scale, width: d.boundingBox.width * scale, height: d.boundingBox.height * scale }]
            : [],
        ),
    };
  }
}

/**
 * Sample faces at 5 fps over [start, end] seconds. Frames are decoded locally;
 * only the model/wasm files are fetched (no user media leaves the device).
 */
export async function sampleFaces(
  file: Blob,
  start: number,
  end: number,
  onProgress?: (fraction: number) => void,
): Promise<FaceSample[]> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return [];
    const { detect, close } = await createDetect(track.displayWidth, track.displayHeight);
    try {
      const sink = new CanvasSink(track, { poolSize: 2, width: DETECT_W });
      const times: number[] = [];
      for (let t = start; t <= end; t += 1 / FACE_FPS) times.push(t);

      const samples: FaceSample[] = [];
      const t0 = performance.now();
      let i = 0;
      for await (const frame of sink.canvasesAtTimestamps(times)) {
        const t = times[i++];
        if (!frame) continue;
        // MediaPipe VIDEO mode needs strictly increasing timestamps (ms).
        samples.push({ t, faces: detect(frame.canvas as HTMLCanvasElement, Math.round(t * 1000)) });
        onProgress?.(i / times.length);
      }
      const multi = samples.filter((x) => x.faces.length > 1).length;
      const jaw = samples.some((x) => x.faces.some((f) => f.jaw !== undefined));
      console.info('[faces]', samples.length, 'samples in', Math.round(performance.now() - t0), 'ms;', multi, 'with 2+ faces; speaker data', jaw);
      // TEMP DEBUG: where are detected faces (center x as % of width, width as % of width)?
      const none = samples.filter((x) => !x.faces.length).length;
      const rows = samples
        .filter((_, k) => k % 10 === 0)
        .map((x) => `${x.t.toFixed(1)}s[${x.faces.map((f) => `${Math.round(((f.x + f.width / 2) / track.displayWidth) * 100)}%/w${Math.round((f.width / track.displayWidth) * 100)}/j${f.jaw?.toFixed(2) ?? '-'}/tx${f.tex?.toFixed(0) ?? '-'}`).join(' ')}]`);
      console.info('[faces-debug] no-face samples', none, '| src', track.displayWidth, 'x', track.displayHeight, '|', rows.join(' '));
      return samples;
    } finally {
      close();
    }
  } finally {
    input.dispose();
  }
}
