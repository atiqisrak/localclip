import { isDesktop } from './env';
import type { Backend } from './types';
import { webBackend } from './web';

export type { Backend, EncodeRequest, Source, TranscribeEvents } from './types';
export { isDesktop } from './env';

let active: Promise<Backend> | null = null;

/**
 * The active backend: native inside the Tauri desktop app, web otherwise.
 * The native module is a lazy chunk, never loaded on the web.
 */
export function getBackend(): Promise<Backend> {
  active ??= isDesktop()
    ? import('./native').then((m) => m.nativeBackend)
    : Promise.resolve(webBackend);
  return active;
}
