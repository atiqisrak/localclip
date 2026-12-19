/** True inside the Tauri desktop app (macOS). No Tauri import needed to check. */
export const isDesktop = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
