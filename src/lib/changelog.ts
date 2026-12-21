export type ChangeKind = 'added' | 'changed' | 'fixed';

export type Release = {
  /** Version label, or "Unreleased". */
  version: string;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  title: string;
  summary?: string;
  changes: { kind: ChangeKind; text: string }[];
};

/** Newest first. Keep in step with CHANGELOG.md. */
export const RELEASES: Release[] = [
  {
    version: 'Windows beta',
    date: '2026-12-21',
    title: 'Windows installer, clearer split view',
    summary: 'The desktop app now builds for Windows, with the same on-device transcription as the Mac app.',
    changes: [
      { kind: 'added', text: 'Windows installer (NSIS, installs per user, no admin needed) with a CPU whisper.cpp engine.' },
      { kind: 'added', text: 'CI builds and smoke-tests the Windows app, and publishes it to the same release as the Mac app.' },
      { kind: 'changed', text: 'The compute badge reads Metal on Mac and CPU on Windows.' },
      { kind: 'fixed', text: 'Split 2-up now tells you when it falls back to a single crop (face tracking unavailable, or fewer than two faces found) instead of failing silently.' },
    ],
  },
  {
    version: 'Mac app',
    date: '2026-12-19',
    title: 'macOS desktop app and docs',
    summary: 'A native Apple Silicon app that transcribes with Metal-accelerated whisper.cpp. Nothing leaves your computer.',
    changes: [
      { kind: 'added', text: 'macOS app (Tauri) with native whisper.cpp transcription, SHA-256 checked model downloads and streamed demo clips.' },
      { kind: 'added', text: 'Docs page covering browser support, models, the clip pipeline, hook scoring, face-tracked crop, exports and privacy.' },
      { kind: 'added', text: 'Redesigned landing page with reels carousel, responsive layout and motion.' },
      { kind: 'added', text: 'Trim handles, an editable transcript and a WebGPU adapter check in the studio.' },
      { kind: 'changed', text: 'Download buttons carry the Apple logo and always point at the latest release.' },
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-18',
    title: 'First release',
    summary: 'A podcast-to-Reels clipper that runs entirely in your browser.',
    changes: [
      { kind: 'added', text: 'Whisper transcription in the browser (WebGPU, with a WASM fallback).' },
      { kind: 'added', text: 'Hook scoring to surface the strongest moments, with a face-tracked 9:16 crop.' },
      { kind: 'added', text: 'Caption presets and export to MP4, SRT and JSON.' },
      { kind: 'added', text: 'Open-source project files: contributing guide, code of conduct, security policy, CI and issue templates.' },
    ],
  },
];
