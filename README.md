# localclip

**Turn a podcast into captioned 9:16 Reels without uploading a single byte.** Transcription, clip scoring, face-tracked cropping and MP4 rendering all run in your browser. MIT.

<!-- GIF: drop a screen recording here (press Shift+D in the app to hide the chrome while recording) -->

## How it works

```
 file ──► mediabunny (stream decode) ──► 16 kHz mono ──► Whisper (worker, WebGPU/WASM) ──► words
                                                                                          │
 energy envelope ◄── RMS 250 ms ◄──────────────────────────────────────────────────────────┤
                                                                                          ▼
                                                   hook scorer: top 3–5 clips, 20–55 s, sentence-aligned
                                                                                          │
 MediaPipe BlazeFace @ 4 fps ──► EMA + deadzone crop (or split 2-up) ──► render worker ──► .mp4 + .srt + .json
                                                      (OffscreenCanvas → WebCodecs H.264 + AAC)
```

Everything stays on the device. The only network traffic is the one-time download of the model and WASM files (Hugging Face, jsDelivr, Google storage), which the browser caches. After that you can switch to airplane mode and the whole pipeline still runs.

## Features

- Whisper `tiny.en` (default), `base.en` or multilingual `tiny`, with word-level timestamps
- Hook scoring: question/number/"you"/contrarian openers, pace, loudness, dead-air penalty, with a visible breakdown
- Speaker-tracked 9:16 crop (6 % deadzone, EMA smoothing) or split 2-up layout
- Caption presets: Hormozi Pop, Minimal Editorial, Terminal Mono
- Export 1080×1920 or 720×1280 MP4, plus `.srt` and `.json`
- `Shift+D` toggles demo-recording mode

## Browser support

Needs WebCodecs video and audio encoding (Chrome / Edge 113+, recent Chromium browsers). WebGPU is used for Whisper when present, otherwise WASM. Unsupported browsers get an explanatory screen.

## Quickstart

```bash
pnpm install
pnpm dev      # http://localhost:3000
pnpm test     # engine unit tests (vitest)
pnpm build    # static export to out/
```

Deploy `out/` to any static host. `vercel.json` sets the COOP/COEP headers that threaded WASM needs.

## Stack

Next.js (static export), React, TypeScript, Tailwind, [mediabunny](https://mediabunny.dev), `@huggingface/transformers`, `@mediapipe/tasks-vision`, vitest.

## Verify it is local

Load a video once so the models are cached, open DevTools, Network tab, go offline, and run it again. No requests go out.

## License

MIT, see [LICENSE](LICENSE).
