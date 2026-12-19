# PLAN.md — localclip (clip.atiqisrak.space)
Browser-native podcast → captioned 9:16 Reels clipper. 100% local, MIT.

## Stack
next (static export), react, typescript, tailwindcss, `mediabunny`, `@huggingface/transformers` (VERIFY major version), `@mediapipe/tasks-vision`, `lucide-react`, dev: `vitest`.

## Target file tree
```
src/app/{layout,page}.tsx
src/components/{TopBar,DropZone,ClipList,Preview9x16,Timeline,CaptionStylePicker,UnsupportedBrowser}.tsx
src/workers/{whisper,render}.worker.ts
src/lib/types.ts
src/lib/engine/{hook-scorer,crop-tracker,captions,srt,energy}.ts (+ *.test.ts)
public/samples/sample-podcast-90s.mp4   (<=5 MB, CC0, licence in LICENSES.md)
```

## Milestones
### M0 Scaffold
- [x] CLAUDE.md, next.config.ts, vercel.json in place; `npm run build` passes on empty app
- [x] TopBar with hardware badge + attribution; JSON-LD in layout
### M1 Engine (pure TS + vitest) — no UI
- [x] `energy.ts`: RMS envelope in 250 ms buckets from Float32Array
- [x] `hook-scorer.ts`: input `WordToken[]` + energy → top N (3–5) non-overlapping clips 20–55 s, start/end on sentence boundaries. Score = hook triggers in first 4 s (question, number/stat, "you", "most people", "secret", "mistake", "stop", contrarian) + pace (2.4–3.8 wps sweet spot) + loudness delta over median − dead-air penalty (>1.2 s silence). Return score 0–100 with breakdown.
- [x] `crop-tracker.ts`: samples (t, faces[]) → per-frame crop x. Deadzone ~~6 %~~ 4 % horizontal drift, ~~EMA alpha 0.12~~ zero-phase smoothing τ 0.3 s, clamp to [cropW/2, videoW−cropW/2]. Split-screen mode when two faces similar width. (Values tuned on real footage; UI/README aligned.)
- [x] `captions.ts`: group words into 3–4 word chunks; active-word index at time t
- [x] `srt.ts`: WordToken[] → .srt
- [x] Tests: sentence-boundary snapping, no overlap, EMA never jumps > X px/frame, deadzone holds, SRT format
### M2 Workers
- [x] `types.ts` message contracts (`model-download-progress`, `transcribing-chunk`, `done`, `error`)
- [x] Ingest: mediabunny STREAM-decodes audio, downmix + resample to 16 kHz mono in chunks (do NOT decodeAudioData the whole file)
- [x] `whisper.worker.ts`: Whisper tiny.en default (switch: base, multilingual tiny), `return_timestamps:'word'`, `chunk_length_s:30`, `stride_length_s:5`; per-module dtype on WebGPU, q8 on WASM (WebGPU = `navigator.gpu` + successful `requestAdapter()`, via `hasWebGPU()`)
- [x] Face sampling at ~~4~~ 5 fps via MediaPipe FaceDetector (VIDEO mode, BlazeFace short-range from official CDN)
### M3 Render
- [x] `render.worker.ts`: OffscreenCanvas 1080×1920 (fast: 720×1280); mediabunny Output + Mp4OutputFormat + BufferTarget; CanvasSource avc 6 Mbps; AAC audio sliced to clip; respect encoder backpressure
- [x] Caption presets: Hormozi Pop, Minimal Editorial, Terminal Mono; lower-third y=72 %
- [x] Export .mp4 + .srt + .json
### M4 Studio UI
- [x] 3-panel NLE: clip list (score badge, editable words) · live 9:16 preview + style switcher · waveform timeline with pan-curve overlay + trim handles (trim snaps to word boundaries, rescored; `engine/clip-edit.ts` + tests)
- [x] "0 KB Sent to Cloud" pill + airplane-mode instruction (Studio header)
- [ ] "Load sample" button using bundled `/public/samples` video — GAP: works via 19 clips in `/public/demo-clips` (98 MB, up to 36 MB each), no `LICENSES.md`; breaks the <5 MB / <15 MB rule
- [x] Unsupported-browser screen (no WebCodecs encode)
### M5 Launch
- [x] Shift+D demo-recording mode (hides chrome)
- [x] README: 1-line hook, GIF placeholder, architecture diagram (0 bytes uploaded), quickstart, MIT
- [ ] (manual, not verified) Verify offline: load models, disable network, run full pipeline

## Acceptance criteria
- 30-min 1080p podcast → 3–5 clips exported with no main-thread freeze (>50 fps UI during processing)
- Crop pan has no visible jitter on a static speaker
- `npm test` + `npm run build` clean; no network requests after model cache (DevTools check)

## Optional later
BYOK LLM re-ranker (sessionStorage key only, never persisted, never logged).
macOS desktop app (Tauri + native whisper.cpp/Metal): see `DESKTOP-PLAN.md`.
