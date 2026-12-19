import type { IngestResult } from '@/lib/ingest';
import type { FaceSample, WordToken } from '@/lib/types';
import type { WhisperModel } from '@/workers/whisper.worker';
import type { RenderRequest } from '@/workers/render.worker';

/**
 * The media source. The web backend reads Blob bytes; the native (Tauri)
 * backend will also carry a filesystem path (DESKTOP-PLAN.md, D2).
 */
export type Source = Blob;

export interface TranscribeEvents {
  /** model download/load progress 0..1 (file = asset name, when known) */
  model(fraction: number, file?: string): void;
  /** transcription progress, 1-based chunk index of total */
  chunk(index: number, total: number): void;
}

export type EncodeRequest = Omit<RenderRequest, 'type' | 'file'>;

/**
 * Everything heavy that touches media or models. `pipeline.ts` and
 * `render/export.ts` only talk to this; the pure engine stays in `engine/`.
 */
export interface Backend {
  kind: 'web' | 'native';
  /** 16 kHz mono PCM + media metadata */
  decodeAudio(src: Source, onProgress?: (fraction: number) => void): Promise<IngestResult>;
  /** May take ownership of `audio` (transferred to a worker). */
  transcribe(audio: Float32Array, model: WhisperModel, ev: TranscribeEvents, signal: AbortSignal): Promise<WordToken[]>;
  sampleFaces(src: Source, start: number, end: number, onProgress?: (fraction: number) => void): Promise<FaceSample[]>;
  encodeClip(src: Source, req: EncodeRequest, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<Blob>;
}
