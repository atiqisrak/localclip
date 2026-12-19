import type { Backend } from './types';
import { webBackend } from './web';

export type { Backend, EncodeRequest, Source, TranscribeEvents } from './types';

/**
 * The active backend. D2/D3 (DESKTOP-PLAN.md) add a native backend chosen when
 * running inside Tauri (`'__TAURI_INTERNALS__' in window`), loaded by dynamic
 * import so the web build never ships Tauri code.
 */
export function getBackend(): Backend {
  return webBackend;
}
