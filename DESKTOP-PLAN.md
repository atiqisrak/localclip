# DESKTOP-PLAN.md: LocalClip for macOS

Wrap the existing web app in a native macOS shell. Move the heavy steps onto the Mac's own hardware: Metal GPU, Neural Engine and the VideoToolbox media engine. The web app at clip.atiqisrak.space stays the primary product. The desktop app is an add-on built from the same repo.

## Goals
- Transcribe a 30-min podcast at least 3× faster than the web version on the same Mac (measured, see Benchmarks).
- Handle long inputs, 2 h or more, without the browser's memory limits.
- Read source files straight from disk, so files are never copied into the page.
- Same UI, same engine, same outputs (.mp4 / .srt / .json).
- Still 100% local. After the one-time model download it makes no network requests, except paste-a-link (D7): it fetches yt-dlp once, and then only the links the user pastes.

## Non-goals
- A native Swift rewrite of the UI.
- Linux builds. Possible later, because Tauri supports them, but not planned. (Windows was added on 2026-12-21: see D6.)
- Any cloud features, accounts, telemetry or auto-update server. Updates are manual downloads from GitHub Releases.

## Approach: Tauri v2 shell plus one native sidecar (whisper.cpp)
```
┌──────────── LocalClip.app ─────────────────┐
│ WKWebView ── loads Next.js static `out/`    │
│   src/lib/engine/*   (unchanged)            │
│   src/lib/backend/   web │ native ◄── picked at runtime
│   decode (mediabunny) ─► 16 kHz PCM ─┐      │
│          │ invoke(): raw PCM chunks, Channel progress
│ Rust core (src-tauri/)               ▼      │
│   models.rs     download + SHA-256 + cache  │
│   transcribe.rs WAV ─► whisper-cli (Metal) ─► words
└─────────────────────────────────────────────┘
```
- **Why Tauri:** the bundle is about 15 MB, against about 150 MB for Electron. It reuses the static export as-is. Rust can spawn the sidecar and stream its progress back to the page.
- **Backend seam:** `src/lib/backend/` has one interface (`types.ts`). `web.ts` wraps the workers; `native.ts` reuses `web.ts` for everything except transcription, which goes to Rust. `getBackend()` picks native when `'__TAURI_INTERNALS__' in window` and loads it as a lazy chunk (about 3 KB), so web users never download it.
- **Change from the first draft (2026-12-19): no ffmpeg.** The web view already stream-decodes audio to 16 kHz PCM, so the native side only needs that PCM. This removes the ffmpeg sidecar, its LGPL licensing work, file paths, the asset protocol and the native file dialog. Cost: the PCM still sits in web-view memory (about 460 MB for 2 h of audio), the same as on the web today. If 2 h+ inputs run out of memory, add ffmpeg decoding later.

```ts
interface Backend {
  kind: 'web' | 'native';
  decodeAudio(src: Source, onProgress?): Promise<IngestResult>;          // both: mediabunny
  transcribe(audio: Float32Array, model, ev: TranscribeEvents, signal): Promise<WordToken[]>; // native: whisper.cpp
  sampleFaces(src: Source, start, end, onProgress?): Promise<FaceSample[]>; // both: MediaPipe (desktop: bundled files)
  encodeClip(src: Source, req: EncodeRequest, onProgress, signal?): Promise<Blob>;           // both: mediabunny + WebCodecs
}
```

## Per-step decisions
| Step | Web | Desktop v1 | Notes |
|---|---|---|---|
| Decode audio | mediabunny stream in a worker | Same | Needs WebCodecs `AudioDecoder` in WKWebView (Safari 26+). |
| Transcription | transformers.js Whisper (WebGPU/WASM) | `whisper-cli` sidecar, Metal | PCM goes over IPC as raw 16-bit chunks of about 8 MB into a WAV in the app cache. Flags: `-oj -ml 1 -sow -pp -t ≤8 -l en|auto`. Each JSON segment is one word, with `offsets` in ms. Progress comes from `progress = N%` on stderr. Cancelling kills the process. |
| Face detection | MediaPipe WASM at 5 fps, CDN | Same code; wasm and models bundled into `public/mediapipe/` by `scripts/desktop-assets.mjs` (SHA-256 pinned) | Works offline. Swift Vision only if profiling says so. |
| Scoring, crop, captions | `src/lib/engine/*` | Same code | No change. |
| Export | mediabunny + WebCodecs in a worker | Same; **measured** by the `[export-bench]` console line | Safari's `VideoEncoder` uses VideoToolbox. An ffmpeg path is only built if D4 numbers say so. |
| Files | `File` from input or drop | Same; window `dragDropEnabled: false` so HTML drop still works | No paths needed. |
| Demo samples | `/demo-clips/` (98 MB, bundled in the site) | Streamed from `clip.atiqisrak.space` (`useSampleSrc()`); `desktop-assets --prune-out` drops them, local media and the onnxruntime wasm from the bundle | dmg 119 MB → 13 MB (CI fails above 40 MB). Samples need internet; your own files don't. |
| Cross-origin isolation | COOP/COEP via `vercel.json` | Not set | Only transformers.js threads needed it, and the desktop app doesn't run that. |

## Models
- Stored in `~/Library/Application Support/space.atiqisrak.localclip/models/`.
- Downloaded on first use from `huggingface.co/ggerganov/whisper.cpp`: `tiny.en`, `base.en` and `tiny` (the same ids as the web app). Each is streamed to a `.part` file, checked against a pinned SHA-256 and size, then renamed.
- Rust commands: `model_status`, `ensure_model` (progress over a `Channel`), `delete_model`. A model picker UI with sizes and delete is later work.
- Not yet: `small.en` (it needs a web-side model id too), and Core ML encoders.
- After download no network calls are made. MediaPipe is bundled. Verify with the macOS firewall or Little Snitch.

## Repo changes
```
src-tauri/                  Cargo.toml, tauri.conf.json, capabilities/ (core:default only), icons/
src-tauri/src/              lib.rs, models.rs, transcribe.rs (+ unit tests)
src-tauri/binaries/         whisper-cli-aarch64-apple-darwin (gitignored, built by script)
scripts/fetch-sidecars.sh   builds whisper.cpp v1.9.6 (commit-pinned) with Metal, static
scripts/desktop-assets.mjs  copies MediaPipe wasm + downloads pinned face models to public/mediapipe/
src/lib/backend/            types, web, native (+ test), env, index
.github/workflows/desktop.yml   macos-latest (arm64): lint, tests, sidecar, cargo test, whisper smoke test, app + dmg, artifacts; Release on desktop-v* tags
```
- **Scripts:** `pnpm tauri dev` / `pnpm tauri build` (both run `pnpm desktop:assets` first). pnpm only.
- **Licences:** whisper.cpp is MIT. No ffmpeg ships.

## Milestones
### D0 Decisions and setup
- [x] Settle the open decisions (see Decisions below)
- [x] macOS access: the owner's Mac for development; GitHub Actions `macos-latest` (arm64) for builds and releases
- [x] Versions pinned (2026-12-19): Tauri 2.13, `@tauri-apps/api` 2.13, whisper.cpp v1.9.6 (`96ec4d98`)
- [ ] VERIFY on a Mac: WebGPU / WebCodecs (`AudioDecoder`, `VideoEncoder`, AAC `AudioEncoder`) in WKWebView on macOS 14 and 15
### D1 Backend seam (web only, no Tauri yet)
- [x] Add `src/lib/backend/` (`types.ts`, `web.ts`, `index.ts`) and move the whisper/render worker calls, ingest and face sampling behind `web.ts`; `pipeline.ts` and `render/export.ts` use `getBackend()`
- [ ] Web app behaves exactly the same (tsc, lint, tests and build pass; still needs a manual browser run: analyze, then export)
### D2 Tauri shell
- [x] `src-tauri/` loads the static `out/` (dev: `localhost:3066`); window 1440×900, HTML drag-drop kept
- [x] MediaPipe served from the bundle on desktop (`desktop-assets.mjs`, pinned hashes); CDN on web
- [x] Top bar and processing screen say "Metal" on desktop (`computeLabel()`)
- [x] ~~Native file dialog → path → asset protocol~~ not needed (see "Change from the first draft")
- [ ] VERIFY on a Mac: `pnpm tauri dev` opens, the UI works, and workers and WASM SIMD run in WKWebView
### D3 Native transcription (the biggest gain)
- [x] `fetch-sidecars.sh` builds pinned whisper.cpp (tag plus commit check) with Metal, static, embedded Metal library
- [x] Rust: `audio_begin` / `audio_append` (raw PCM, `x-job` header) / `transcribe` (Channel progress) / `cancel_transcribe`
- [x] Energy: reuse the web-side PCM (no Rust command needed)
- [x] whisper JSON → `WordToken[]` (one word per segment; drops `[BLANK_AUDIO]` style markers). Rust unit tests for this, the progress parser and the WAV header; vitest for the PCM conversion
- [x] CI smoke test: `say` → 16 kHz WAV → `whisper-cli` with the app's exact flags → asserts single-word segments and progress lines
- [x] Model manager: download, verify SHA-256, status, delete (Rust); UI picker later
- [ ] VERIFY on a Mac: a real podcast's word timestamps within ±80 ms of the web output; fill in the Benchmarks table
### D4 Export (measure first)
- [x] `[export-bench]` console line per clip: backend, resolution, face time, encode time, realtime factor
- [ ] Run the same 3 clips in Chrome (web) and in the desktop app; record the numbers below
- [ ] Only if desktop export is more than 2× slower than realtime: build the ffmpeg + VideoToolbox path and check captions match pixel for pixel

### D5 Ship
- [x] Bundle ID `space.atiqisrak.localclip`; icons generated from `icon-logo.png` with `pnpm tauri icon` (macOS sizes only, about 700 KB)
- [x] Ad-hoc signed via `bundle.macOS.signingIdentity: "-"`; CI checks it with `codesign --verify`; no secrets
- [x] `desktop-v*` tag → GitHub Release with `.dmg` + `SHA256SUMS.txt` (workflow `release` job)
- [ ] Add a "Download for Mac (Apple Silicon)" link on the landing page, shown only on macOS
- [x] README section: desktop vs web, and how to get past Gatekeeper on first launch ("Open Anyway" or `xattr`); developer guide in `docs/desktop.md`

### D6 Windows (added 2026-12-21)
- [x] `tauri.windows.conf.json`: NSIS installer, `icon.ico`, per-user install
- [x] `fetch-sidecars.sh` builds whisper.cpp for `x86_64-pc-windows-msvc` (CPU, AVX2, static runtime, no OpenMP)
- [x] `desktop-windows.yml`: lint, tests, sidecar, `cargo test`, NSIS build, whisper smoke test (Windows speech synthesis → 16 kHz WAV → the app's exact flags), size check (≤ 40 MB), checksums
- [x] One GitHub Release for both platforms: either workflow creates it, the other attaches files; shared notes in `.github/release-notes.md`
- [x] Top bar says "CPU" on Windows
- [ ] VERIFY: first CI run is green; fix whatever breaks (the code was written without a Rust toolchain on hand)
- [ ] VERIFY on a Windows PC: install, open, analyze a podcast, export. WebGPU / WebCodecs in WebView2; SmartScreen steps match the README
- [ ] Benchmark CPU whisper.cpp against the web version with WebGPU on the same PC. **On a PC with a discrete GPU the web version may win**, so the "several times faster" claim is Mac-only until measured
- [ ] GPU transcription: whisper.cpp with Vulkan (works on NVIDIA, AMD and Intel). Needs the Vulkan SDK in CI; check that it falls back to CPU when no device is found
- [ ] Code signing: apply to SignPath Foundation (free for open source), then add the signing step to CI
- [ ] Windows download button on the landing page and docs, after the first release exists

### D7 Paste a link (desktop only, added 2026-12-21)
Users should not have to download a video and then upload it. In the desktop app they paste a link; yt-dlp runs **on their own computer** (their IP, their connection), and the result goes through the normal pipeline. Not in the web app: browsers cannot run yt-dlp, and a server for it would break "nothing leaves your device" and cost bandwidth.

- **yt-dlp is fetched on first use**, not bundled (sites change often; a bundled copy goes stale). Stored in the app data folder. Checked against the SHA-256 list published with its release. "Update the downloader and retry" re-fetches it when a site breaks.
- **JS runtime for YouTube:** quickjs-ng v0.18.0 (about 1.5 MB), pinned by SHA-256, passed with `--js-runtimes quickjs:<path>`.
- **No ffmpeg.** YouTube serves 720p and above as separate video and audio streams. yt-dlp downloads each in its own pass (`v.*`, then `a.*` only if the video has no audio). The web view joins them by copying packets with mediabunny (`src/lib/link/merge.ts`), with no re-encoding.
- **Files stay in the app cache** (`link/job-N`) and reach the page in 8 MB chunks over IPC (`link_read`), the same way audio goes the other way. They are deleted after loading, on cancel, and at the next start.
- **Quality:** 480 / 720 (default) / 1080, H.264 preferred. The page holds the whole file in memory, so downloads over 2 GB are refused.
- **Safety:** only `http(s)` links with no spaces are accepted, the link goes after `--` so it can never be read as an option, and `--ignore-config` is set.
- **Verified on a Windows PC with the real yt-dlp:** the exact argument list on a YouTube video (separate 720p video and audio, no ffmpeg), the progress, title and codec output formats, error output, and `mergeAv` on the two downloaded files (one playable MP4 with both tracks, correct length).
- [x] `src-tauri/src/ytdlp.rs`: `tools_status`, `ensure_tools`, `link_begin`, `link_download`, `link_read`, `link_discard`; unit tests
- [x] `src/lib/link/`: `fetchLink`, `mergeAv`, name and error helpers (+ tests); `LinkScreen`; "Paste a link" button (desktop only)
- [ ] VERIFY: CI green (the Rust was written without a compiler on hand)
- [ ] VERIFY in the real app on Windows: paste a YouTube link, watch it download, analyze, export
- [ ] VERIFY on a Mac: the downloaded `yt-dlp_macos` and `qjs-darwin-arm64` run (they are unsigned downloads without the quarantine flag, so they should), and WKWebView decodes what comes back
- [ ] Decide: very long videos (2 h+) need more memory than the page can hold. If that matters, hand the file to the page by path instead of copying it
- [ ] Playlists and channels (`--no-playlist` is set), cookies for sign-in sites, and a clip-range option (download only the part you want) are out of scope for now
- **Terms of service:** downloading is the user's action, on their machine, of content they choose. The screen reminds them to use only videos they have the right to use. Some sites forbid downloading in their terms; this is why it is a desktop feature and not a hosted service.

## Benchmarks (fill in during D3 and D4)
| Input | Web, Chrome WebGPU | Desktop, whisper.cpp Metal | Desktop, + Core ML |
|---|---|---|---|
| 30 min, tiny.en | | | |
| 30 min, base.en | | | |
| 30 min, small.en | n/a (too slow) | | |
| Export 3 clips, 1080p (`[export-bench]` realtime) | | | |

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
   - **GitHub Actions (`macos-latest` (arm64)) is the default for builds and releases.** Anyone can reproduce a release from the workflow, which keeps it open-source friendly.
4. **Code location:** the same repo, with `src-tauri/` beside `src/`.
