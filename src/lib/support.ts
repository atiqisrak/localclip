import { isDesktop } from '@/lib/backend/env';

export type FeatureState = 'ok' | 'fallback' | 'missing';

export interface Support {
  webgpu: FeatureState;
  webcodecs: FeatureState;
  workers: FeatureState;
  /** false when something required is missing */
  usable: boolean;
}

type GpuNavigator = { gpu?: { requestAdapter(): Promise<unknown | null> } };
let gpuCheck: Promise<boolean> | null = null;

/**
 * True only when `navigator.gpu` exists AND an adapter is actually returned.
 * Works on the main thread and inside workers. Result is cached per context.
 */
export function hasWebGPU(): Promise<boolean> {
  gpuCheck ??= (async () => {
    const gpu = (navigator as unknown as GpuNavigator).gpu;
    if (!gpu) return false;
    try {
      return (await gpu.requestAdapter()) != null;
    } catch {
      return false;
    }
  })();
  return gpuCheck;
}

export type ComputeLabel = 'Metal' | 'CPU' | 'WebGPU' | 'WASM';

/** What transcription runs on: whisper.cpp in the desktop app (Metal on Mac, CPU on Windows), else WebGPU or WASM. */
export async function computeLabel(): Promise<ComputeLabel> {
  if (isDesktop()) return /Mac/i.test(navigator.userAgent) ? 'Metal' : 'CPU';
  return (await hasWebGPU()) ? 'WebGPU' : 'WASM';
}

export function detectSupport(): Support {
  const webgpu: FeatureState = 'gpu' in navigator ? 'ok' : 'fallback';
  const webcodecs: FeatureState =
    typeof VideoEncoder !== 'undefined' && typeof AudioDecoder !== 'undefined' ? 'ok' : 'missing';
  const workers: FeatureState =
    typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' ? 'ok' : 'missing';
  return { webgpu, webcodecs, workers, usable: webcodecs === 'ok' && workers === 'ok' };
}
