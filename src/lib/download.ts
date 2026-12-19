import { useSyncExternalStore } from 'react';
import { isDesktop } from '@/lib/backend/env';

/** Mac builds are published as GitHub Releases on `desktop-v*` tags. */
export const MAC_DOWNLOAD_URL = 'https://github.com/atiqisrak/localclip/releases/latest';

const noop = () => () => {};

/** True inside the Tauri app. False during SSR and the first client render, so hydration matches. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(noop, isDesktop, () => false);
}
