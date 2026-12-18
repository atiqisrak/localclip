export interface WordToken {
  text: string;
  /** seconds */
  start: number;
  end: number;
}

export interface ScoreBreakdown {
  hook: number;
  pace: number;
  loudness: number;
  deadAir: number;
}

export interface Clip {
  start: number;
  end: number;
  /** 0-100 */
  score: number;
  breakdown: ScoreBreakdown;
  words: WordToken[];
}

export interface FaceBox {
  /** pixels, top-left origin */
  x: number;
  y: number;
  width: number;
  height: number;
  /** jaw-open blendshape 0..1 when the landmarker ran; drives active-speaker choice */
  jaw?: number;
  /** luma std-dev inside the box: flat cartoon/poster faces score low, real faces high */
  tex?: number;
}

export interface FaceSample {
  t: number;
  faces: FaceBox[];
}

export interface CaptionChunk {
  words: WordToken[];
  start: number;
  end: number;
}

export interface CropPoint {
  t: number;
  /** left edge of the crop window, pixels */
  x: number;
  mode: 'single' | 'split';
}

/** Worker -> main thread messages (used from M2). */
export type WorkerMessage =
  | { type: 'model-download-progress'; file: string; progress: number }
  | { type: 'transcribing-chunk'; index: number; total: number }
  | { type: 'done'; words: WordToken[] }
  | { type: 'error'; message: string };
