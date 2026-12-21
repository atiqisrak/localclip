/** True inside the Tauri desktop app (macOS or Windows). No Tauri import needed to check. */
export const isDesktop = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
