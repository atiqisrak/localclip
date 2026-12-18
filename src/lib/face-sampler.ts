import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { FaceDetector, FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { FaceBox, FaceSample } from '@/lib/types';

const WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm';
const MODELS = 'https://storage.googleapis.com/mediapipe-models';
const LANDMARKER_URL = `${MODELS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`;
const DETECTOR_URL = `${MODELS}/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite`;

/** Frames are downscaled before detection; results are mapped back to source pixels. */
const DETECT_W = 640;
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
      runningMode: 'VIDEO',
      numFaces: 3,
      outputFaceBlendshapes: true,
      minFaceDetectionConfidence: 0.5,
    });
    return {
      close: () => lm.close(),
      detect: (canvas, tMs) => {
        const r = lm.detectForVideo(canvas, tMs);
        return r.faceLandmarks.map((pts, i) => {
          let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
          for (const p of pts) {
            if (p.x < x0) x0 = p.x;
            if (p.x > x1) x1 = p.x;
            if (p.y < y0) y0 = p.y;
            if (p.y > y1) y1 = p.y;
          }
          const jaw = r.faceBlendshapes?.[i]?.categories.find((c) => c.categoryName === 'jawOpen')?.score;
          return { x: x0 * srcW, y: y0 * srcH, width: (x1 - x0) * srcW, height: (y1 - y0) * srcH, jaw };
        });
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
      return samples;
    } finally {
      close();
    }
  } finally {
    input.dispose();
  }
}
