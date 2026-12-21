<div align="center">

<img src="docs/assets/logo.png" alt="localclip" width="240" />

# localclip

**One long video in. Captioned Reels out.**<br/>
Transcription, clip scoring, face-tracked cropping and MP4 rendering all run in your browser. Nothing is uploaded.

<br/>

[![License: MIT](https://img.shields.io/badge/license-MIT-b8f233?style=for-the-badge&labelColor=111111)](LICENSE)
[![CI](https://img.shields.io/github/actions/workflow/status/atiqisrak/localclip/ci.yml?branch=main&style=for-the-badge&label=CI&labelColor=111111)](https://github.com/atiqisrak/localclip/actions/workflows/ci.yml)
[![Bytes uploaded](https://img.shields.io/badge/bytes_uploaded-0-6f67e0?style=for-the-badge&labelColor=111111)](#verify-it-is-local)
[![No server](https://img.shields.io/badge/server-none-3b5bff?style=for-the-badge&labelColor=111111)](#how-it-works)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss&logoColor=white)
![WebGPU](https://img.shields.io/badge/WebGPU-accelerated-b8f233?logoColor=white)
![WebCodecs](https://img.shields.io/badge/WebCodecs-H.264%20%2B%20AAC-c9b6ff)
![Whisper](https://img.shields.io/badge/Whisper-in%20the%20browser-ffc9a8)
![MediaPipe](https://img.shields.io/badge/MediaPipe-BlazeFace-ff6b5e)
![pnpm](https://img.shields.io/badge/pnpm-only-f69220?logo=pnpm&logoColor=white)
![Vitest](https://img.shields.io/badge/tested_with-Vitest-6e9f18?logo=vitest&logoColor=white)

[Live demo](https://clip.atiqisrak.space) · [Quickstart](#quickstart) · [How it works](#how-it-works) · [Contributing](CONTRIBUTING.md)

<br/>

<img src="docs/assets/demo.gif" alt="Demo: pick a sample reel, watch the local pipeline run, then edit clips and caption styles in the Studio" width="920" />

</div>

<br/>

## Why

Most clipping tools upload your footage to a server, then charge you for the minutes or stamp a watermark on the result. localclip does the whole job on your own machine. Drop in a podcast or talk, review the clips it finds, and export vertical MP4s with captions burned in.

- **Private by construction.** There is no backend. The app is a static export, so there is nowhere for your video to go.
- **No account, no watermark, no per-minute pricing.**
- **Fast on a decent GPU.** Whisper runs on WebGPU when available and falls back to WASM.

## See it work

<div align="center">

<img src="docs/assets/start.jpg" alt="localclip start screen: drop a podcast or talk, pick a Whisper model, or browse 19 sample reels" width="920" />

<br/><br/>

<img src="docs/assets/studio.jpg" alt="The Studio screen: detected clips, a 9:16 preview with Hormozi Pop captions, the face-tracked source crop, transcript, hook-score breakdown and timeline" width="920" />

<sub>The Studio: 9:16 preview with captions, the face-tracked source crop, a click-to-seek transcript, the hook-score breakdown and a waveform timeline.</sub>

<br/><br/>

<img src="docs/assets/samples.jpg" alt="The sample library: 19 short vertical reels you can analyze with one click" width="920" />

<sub>19 sample reels ship with the app, so you can try the whole pipeline without bringing a file.</sub>

</div>

## Features

| | |
|---|---|
| **Whisper in a worker** | `whisper-tiny.en` (default), `whisper-base.en` or multilingual `tiny`, with word-level timestamps. |
| **Hook scoring** | Scores question, number, "you" and contrarian openers, pace and loudness, with a dead-air penalty. The breakdown is visible, not a black box. |
| **Face-tracked 9:16 crop** | BlazeFace at 5 fps, a 4% deadzone and zero-phase smoothing keep the speaker framed without jitter. Click a face to lock the crop on them. |
| **Caption presets** | Hormozi Pop, Minimal Editorial and Terminal Mono, drawn in sync with the words. |
| **Timeline** | Waveform with clip markers, a playhead, the camera-pan track, and trim handles that snap to word boundaries. |
| **Editable transcript** | Double-click a word to fix it (empty removes it). Edits flow into the captions, `.srt` and `.json`. |
| **Export** | `.mp4` rendered on-device with WebCodecs, plus `.srt` and `.json`. 1080×1920 or 720×1280. |
| **Zero server** | Static export. The only network traffic is the one-time model download. |

## How it works

```
 file ──► mediabunny (stream decode) ──► 16 kHz mono ──► Whisper (worker, WebGPU/WASM) ──► words
                                                                                          │
 energy envelope ◄── RMS 250 ms ◄──────────────────────────────────────────────────────────┤
                                                                                          ▼
                                                   hook scorer: top clips, sentence-aligned
                                                                                          │
 MediaPipe BlazeFace @ 5 fps ──► smoothed deadzone crop (or split 2-up) ──► render worker ──► .mp4 + .srt + .json
                                                      (OffscreenCanvas → WebCodecs H.264 + AAC)
```

1. **Ingest.** The file is stream-decoded and resampled to 16 kHz mono. An RMS energy envelope is computed alongside.
2. **Transcribe.** A Whisper model runs in a Web Worker and returns word-level timestamps.
3. **Score.** The hook scorer picks sentence-aligned clips and breaks each score into hook triggers, pace, vocal energy and dead-air penalty.
4. **Frame.** Faces are sampled at 5 fps and turned into a smoothed 9:16 crop path.
5. **Render.** A render worker draws frames and captions to an `OffscreenCanvas` and encodes with WebCodecs.

The only requests the app makes are the one-time downloads of the model and WASM files (Hugging Face, jsDelivr, Google storage). The browser caches them, and after that the pipeline runs offline.

## Quickstart

Requires Node 22 and [pnpm](https://pnpm.io). This repo is pnpm-only.

```bash
git clone https://github.com/atiqisrak/localclip.git
cd localclip
pnpm install
pnpm dev      # http://localhost:3066
```

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server on port 3066 |
| `pnpm test` | Engine unit tests (Vitest) |
| `pnpm lint` | ESLint |
| `pnpm build` | Static export to `out/` |

Deploy `out/` to any static host. [`vercel.json`](vercel.json) sets the COOP and COEP headers that threaded WASM needs.

## Mac app (beta)

A native macOS build for Apple Silicon (macOS 14+). It runs the same UI, but transcribes with [whisper.cpp](https://github.com/ggml-org/whisper.cpp) on the Mac's GPU (Metal) instead of in the browser. Media still never leaves your machine. Whisper models download once, checked against a SHA-256 checksum, and demo samples stream from this site.

Builds come from GitHub Actions. They are ad-hoc signed but not notarized, so on first launch use **System Settings → Privacy & Security → Open Anyway**, or run:

```bash
xattr -dr com.apple.quarantine /Applications/LocalClip.app
```

## Windows app (beta)

A native Windows build (64-bit, Windows 10 or 11, CPU with AVX2). Same UI and same local-only rules as the Mac app. Transcription runs whisper.cpp on the **CPU** for now; GPU support is planned. If you have a good graphics card, the browser version (WebGPU) may be as fast, so compare both.

The installer is not code-signed yet, so Windows SmartScreen may say "Windows protected your PC". Choose **More info → Run anyway**.

## Paste a link (desktop apps)

Both desktop apps can take a video link (YouTube and most other sites) instead of a file. A small downloader ([yt-dlp](https://github.com/yt-dlp/yt-dlp)) runs on your own computer, so nothing goes through our servers. The first time, it is downloaded once (about 25 MB) and checked against its published checksum. Only use videos you own or have permission to clip. The browser version does not have this: web pages cannot run it.

To build either app yourself, see [docs/desktop.md](docs/desktop.md). The plan and decisions are in [DESKTOP-PLAN.md](DESKTOP-PLAN.md).

## Browser support

| Browser | Status |
|---|---|
| Chrome / Edge 113+ | Full support. WebGPU for Whisper, WebCodecs for encoding. |
| Other recent Chromium | Works when WebCodecs video and audio encoding are present. Whisper falls back to WASM without WebGPU. |
| Firefox / Safari | Shows an explanatory screen if the required APIs are missing. |

The app checks for `VideoEncoder`, `AudioDecoder`, `Worker` and `OffscreenCanvas` before it starts.

## Verify it is local

Load a video once so the models are cached. Open DevTools, go to the Network tab, switch to offline, and run it again. No requests go out and the pipeline still finishes.

## Project structure

```
src/
├─ app/                  Next.js app router (layout, page state machine, tokens)
├─ components/screens/   Start, Samples, Processing, Studio, Timeline, Export
├─ lib/
│  ├─ engine/            Pure, unit-tested logic: hook scorer, crop tracker,
│  │                     captions, energy, resample, dedupe, SRT
│  ├─ render/            Frame drawing and the export pipeline
│  ├─ pipeline.ts        decode → transcribe → score
│  └─ ingest.ts          Streaming decode to 16 kHz mono
└─ workers/              whisper.worker.ts, render.worker.ts
public/demo-clips/       The 19 sample reels and their posters
```

## Tech stack

[Next.js](https://nextjs.org) (static export) · React · TypeScript · Tailwind CSS · [mediabunny](https://mediabunny.dev) · [`@huggingface/transformers`](https://github.com/huggingface/transformers.js) · [`@mediapipe/tasks-vision`](https://ai.google.dev/edge/mediapipe) · [Vitest](https://vitest.dev) · Plus Jakarta Sans and JetBrains Mono.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) first. Report security problems as described in [SECURITY.md](SECURITY.md). Notable changes are tracked in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE) © [Atiq Israk](https://atiqisrak.space)

<div align="center">
<br/>
<img src="docs/assets/icon.png" alt="localclip icon" width="56" />
<br/>
<sub>Built by <a href="https://atiqisrak.space">Atiq Israk</a>. Your video never leaves your device.</sub>
</div>
