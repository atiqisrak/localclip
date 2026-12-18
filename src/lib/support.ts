export type FeatureState = 'ok' | 'fallback' | 'missing';

export interface Support {
  webgpu: FeatureState;
  webcodecs: FeatureState;
  workers: FeatureState;
  /** false when something required is missing */
  usable: boolean;
}

export function detectSupport(): Support {
  const webgpu: FeatureState = 'gpu' in navigator ? 'ok' : 'fallback';
  const webcodecs: FeatureState =
    typeof VideoEncoder !== 'undefined' && typeof AudioDecoder !== 'undefined' ? 'ok' : 'missing';
  const workers: FeatureState =
    typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' ? 'ok' : 'missing';
  return { webgpu, webcodecs, workers, usable: webcodecs === 'ok' && workers === 'ok' };
}
