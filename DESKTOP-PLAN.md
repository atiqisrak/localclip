# DESKTOP-PLAN.md: LocalClip for macOS

Wrap the existing web app in a native macOS shell. Move the heavy steps onto the Mac's own hardware: Metal GPU, Neural Engine and the VideoToolbox media engine. The web app at clip.atiqisrak.space stays the primary product. The desktop app is an add-on built from the same repo.

## Goals
- Transcribe a 30-min podcast at least 3× faster than the web version on the same Mac (measured, see Benchmarks).
- Handle long inputs, 2 h or more, without the browser's memory limits.
- Read source files straight from disk, so files are never copied into the page.
- Same UI, same engine, same outputs (.mp4 / .srt / .json).
- Still 100% local. After the one-time model download it makes no network requests.

## Non-goals
- A native Swift rewrite of the UI.
- Windows or Linux builds. Possible later, because Tauri supports them, but not planned.
- Any cloud features, accounts, telemetry or auto-update server. Updates are manual downloads from GitHub Releases.

## Approach: Tauri v2 shell plus native helper binaries
```
┌──────────── LocalClip.app ────────────┐
│ WKWebView ── loads Next.js static `out/` │
│   src/lib/engine/*   (unchanged)          │
│   src/lib/backend/   web │ native ◄── picked at runtime
│          │ invoke() / events               │
│ Rust core (src-tauri/)                     │
│   transcribe ─► whisper.cpp  (Metal + Core ML / ANE)
│   probe/audio ─► ffmpeg                    │
│   export? ─► ffmpeg h264_videotoolbox  (only if D4 shows a gain)
└────────────────────────────────────────────┘
```
- **Why Tauri:** the bundle is about 15 MB, against about 150 MB for Electron. It reuses the static export as-is. Rust can spawn the helper binaries and stream their progress back to the page.
- **Backend seam:** a new `src/lib/backend/` with one interface. `web.ts` wraps today's workers and `native.ts` calls Tauri commands. `pipeline.ts` and `export.ts` talk only to this interface. The app picks the backend from `'__TAURI_INTERNALS__' in window`. The web build never imports any Tauri code (dynamic import plus an alias to `empty-module.ts`).

```ts
interface Backend {
  kind: 'web' | 'native';
  openSource(): Promise<Source>;                    // native: file dialog → path + asset URL for <video>
  transcribe(src: Source, model: ModelId, on: Progress): Promise<WordToken[]>;
  energy(src: Source): Promise<Float32Array>;       // native: ffmpeg → 16 kHz PCM → engine/energy.ts
  faces(src: Source, on: Progress): Promise<FaceSample[]>;
  exportClip(src: Source, clip: Clip, s: ExportSettings, on: Progress): Promise<Blob | string>; // string = saved path
}
```

## Per-step decisions
| Step | Web today | Desktop v1 | Notes |
|---|---|---|---|
| Decode audio | mediabunny stream in a worker | `ffmpeg -i <path> -ac 1 -ar 16000 -f f32le` | No size limit. Energy is computed from the same PCM. |
| Transcription | transformers.js Whisper (WebGPU/WASM) | `whisper.cpp` sidecar with Metal; Core ML encoder when the model has one | Word timestamps via `--output-json-full` (`-ojf`) plus per-token timing, mapped to `WordToken[]`. Progress is parsed from stderr. |
| Face detection | MediaPipe WASM at 5 fps | **Keep MediaPipe** (it runs in WKWebView) | Swift Vision via a Tauri plugin is a later option; build it only if profiling shows MediaPipe is the bottleneck. |
| Scoring, crop, captions | `src/lib/engine/*` | Same code | No change. |
| Export | mediabunny + WebCodecs in a worker | **Measure first.** Safari's WebCodecs `VideoEncoder` already uses VideoToolbox | If it is too slow, render captions as PNG frames or ASS subtitles and encode with ffmpeg `h264_videotoolbox`. Caption looks must match the canvas presets pixel for pixel, which is the main risk. |
| Files | `File` copied into the page | Native path from the dialog; preview through the `asset:` protocol (`convertFileSrc`) | Save the export to a user-picked folder. |

## Models
- Stored in `~/Library/Application Support/space.atiqisrak.localclip/models/`.
- First run downloads the ggml Whisper models from Hugging Face (tiny.en, base.en, small.en, plus a multilingual option), and the Core ML encoder `.mlmodelc` if one exists. Each download is checked against a pinned SHA-256.
- Model picker UI shows size, speed and accuracy, with a delete button.
- After download no network calls are made. Verify with the macOS firewall or Little Snitch.

## Repo changes
```
src-tauri/                  Rust core, tauri.conf.json, capabilities/ (fs scoped to user-picked paths + model dir)
src-tauri/binaries/         whisper-cli-aarch64-apple-darwin, ffmpeg-aarch64-apple-darwin  (gitignored, fetched by script)
scripts/fetch-sidecars.sh   builds/downloads pinned whisper.cpp + ffmpeg (LGPL build) with checksums
src/lib/backend/{index,web,native}.ts
.github/workflows/desktop.yml   macos-14 (Apple Silicon) runner: build, sign, notarize, attach .dmg to Release
```
- **Scripts:** `pnpm tauri dev` and `pnpm tauri build`, with `@tauri-apps/cli` as a dev dependency. pnpm only.
- **Licences:** ffmpeg must be an LGPL build (no `--enable-gpl`), and its licence goes in `LICENSES.md`. whisper.cpp is MIT.

## Milestones
### D0 Decisions and setup
- [x] Settle the open decisions (see Decisions below)
- [x] macOS access: the owner's Mac for development; GitHub Actions `macos-14` for builds and releases
- [ ] VERIFY current versions: Tauri v2.x, whisper.cpp release, and the WebGPU / WebCodecs state in WKWebView on macOS 14 and 15
### D1 Backend seam (web only, no Tauri yet)
- [x] Add `src/lib/backend/` (`types.ts`, `web.ts`, `index.ts`) and move the whisper/render worker calls, ingest and face sampling behind `web.ts`; `pipeline.ts` and `render/export.ts` use `getBackend()`
- [ ] Web app behaves exactly the same (tsc, lint, 37 tests and build pass; still needs a manual browser run: analyze, then export)
### D2 Tauri shell
- [ ] `src-tauri/` loads the static `out/`; app opens, UI works with the **web** backend inside WKWebView
- [ ] Check in WKWebView: workers, WASM SIMD, SharedArrayBuffer (do we still need cross-origin isolation?), and that the MediaPipe CDN load is replaced by a bundled model
- [ ] Native file dialog → path → `<video>` preview through the asset protocol
### D3 Native transcription (the biggest gain)
- [ ] `fetch-sidecars.sh` builds pinned whisper.cpp with Metal + Core ML and pinned LGPL ffmpeg, with checksums
- [ ] Rust command `transcribe(path, model)` runs ffmpeg → PCM → whisper-cli, streams progress events, and returns `WordToken[]`
- [ ] Rust command `energy(path)`, or reuse the PCM from ffmpeg
- [ ] Map whisper.cpp tokens to words; test against a fixture transcript (word count and timestamps within ±80 ms of the web output)
- [ ] Model manager: download, verify SHA-256, list, delete
### D4 Export (measure first)
- [ ] Benchmark mediabunny export inside WKWebView against the web version in Chrome
- [ ] Only if it is more than 2× slower than realtime: build the ffmpeg + VideoToolbox path and check that captions match pixel for pixel
### D5 Ship
- [ ] Bundle ID `space.atiqisrak.localclip`; app icon from `icon-logo.png` (shrink the 7.5 MB source first)
- [ ] CI ad-hoc signs (`codesign --force --deep -s -`); no notarization and no signing secrets needed
- [ ] Attach `.dmg` plus a SHA-256 checksum to GitHub Releases; add a "Download for Mac (Apple Silicon)" link on the landing page, shown only on macOS
- [ ] README section: desktop vs web, and how to get past Gatekeeper on first launch ("Open Anyway" or `xattr`)

## Benchmarks (fill in during D3 and D4)
| Input | Web, Chrome WebGPU | Desktop, whisper.cpp Metal | Desktop, + Core ML |
|---|---|---|---|
| 30 min, tiny.en | | | |
| 30 min, base.en | | | |
| 30 min, small.en | n/a (too slow) | | |
| Export 3 clips, 1080p | | | |

## Acceptance criteria
- 30-min 1080p podcast: transcription at least 3× faster than web on the same Mac; 3–5 clips exported; UI stays responsive.
- A 2-hour input completes without crashing or swapping heavily on a 16 GB Mac.
- No network requests after the models are downloaded.
- The web build is unchanged: no Tauri code in `out/`, and the same tests and size.
- The CI-built `.dmg` installs and runs on a clean Apple Silicon Mac after following the README's Gatekeeper steps.

## Risks
- **WKWebView gaps:** WebGPU, WebCodecs encode and SharedArrayBuffer may behave differently from Chrome. D2 checks this before any native work starts.
- **whisper.cpp word timing** is per token and less precise than Whisper's own word timestamps. It may need a small alignment step, for example the DTW token-timestamp option.
- **Caption mismatch** if export moves to ffmpeg. This is why D4 is gated on a benchmark.
- **Unsigned app friction:** some users will be put off by the Gatekeeper prompt. Revisit Developer ID signing if users ask for it.
- **ffmpeg licensing:** shipping a GPL build would force GPL on the app. Use an LGPL build only.

## Decisions (2026-12-19)
1. **Apple Silicon only (arm64).** Target `aarch64-apple-darwin`. No Intel or universal builds.
2. **No Apple Developer account.** Builds are ad-hoc signed (`codesign -s -`, which arm64 requires) and not notarized. Gatekeeper will block the first launch, so the README must explain how to open it:
   - macOS 15 and later: System Settings → Privacy & Security → "Open Anyway".
   - Or run `xattr -dr com.apple.quarantine /Applications/LocalClip.app`.
3. **Build machines:**
   - The owner's Mac is for development (`pnpm tauri dev`).
   - **GitHub Actions (`macos-14`) is the default for builds and releases.** Anyone can reproduce a release from the workflow, which keeps it open-source friendly.
4. **Code location:** the same repo, with `src-tauri/` beside `src/`.
