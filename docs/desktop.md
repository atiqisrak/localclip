# LocalClip desktop apps: developer guide

How the macOS and Windows apps are built, run, tested and released. The sections are written for the Mac app unless they say otherwise; Windows is in its own section below. The plan and the reasons behind each decision are in [DESKTOP-PLAN.md](../DESKTOP-PLAN.md); this file is the practical side.

_Last updated: 2026-12-19._

## Status

| Area | State |
|---|---|
| Backend seam (D1) | Done. The web app runs through `getBackend()`. |
| Tauri shell (D2) | Built and signed in CI. **Not yet opened on a real Mac.** |
| Native transcription (D3) | whisper.cpp v1.9.6 with Metal. The CI smoke test transcribes generated speech correctly. **Speed not yet measured on a real Mac.** |
| Export benchmark (D4) | The `[export-bench]` log line is in place. **Numbers not yet collected.** |
| Ship (D5) | CI builds a 13 MB `.dmg`. A `desktop-v*` tag publishes a Release. No release made yet. |

Only Apple Silicon (arm64) on macOS 14 or later is supported. The app is ad-hoc signed and not notarized, because there is no Apple Developer account.

## How it works (one minute)

- The app is the same Next.js static export as the website (`out/`), shown in a Tauri window (WKWebView).
- `src/lib/backend/index.ts` checks for Tauri (`'__TAURI_INTERNALS__' in window`) and loads `native.ts`; otherwise it uses `web.ts`.
- **Only transcription is native.**
  1. The page decodes audio as it does on the web.
  2. It sends 16-bit PCM chunks to Rust over IPC.
  3. Rust writes a WAV file to the app cache and runs the `whisper-cli` sidecar with Metal.
  4. Rust streams the progress back and returns the words.
- Face tracking, scoring, captions and export run the web code inside the app.
- MediaPipe files are bundled (`public/mediapipe/`, created at build time), so face tracking works offline.
- Demo samples are **not** bundled. They stream from `https://clip.atiqisrak.space/demo-clips/`. Your own files work offline.

## Where things live

| Path | What |
|---|---|
| `src-tauri/tauri.conf.json` | App name, bundle id `space.atiqisrak.localclip`, window, sidecar, ad-hoc signing, build hooks |
| `src-tauri/src/models.rs` | Whisper model download, SHA-256 check, status, delete. **Model pins are here.** |
| `src-tauri/src/transcribe.rs` | PCM staging, the `whisper-cli` run, progress parsing, cancel, and Rust unit tests |
| `src-tauri/capabilities/default.json` | Page permissions: `core:default` only. The shell is never exposed to the page. |
| `src/lib/backend/` | `types.ts` (interface), `web.ts`, `native.ts`, `env.ts` (`isDesktop()`), `index.ts` (`getBackend()`) |
| `src/lib/samples.ts` | `useSampleSrc()`: local sample URLs on the web, remote ones in the app |
| `scripts/fetch-sidecars.sh` | Builds `whisper-cli` from a pinned tag **and** commit. **The whisper.cpp pin is here.** |
| `scripts/desktop-assets.mjs` | Copies the MediaPipe wasm and downloads the face models (pinned SHA-256). `--prune-out` strips videos and the browser-only wasm from `out/`. |
| `.github/workflows/desktop.yml` | The macOS CI build, smoke test, size check, artifacts, and Release on tags |

## Run it on your Mac

One-time setup:
```bash
xcode-select --install                 # compilers
curl https://sh.rustup.rs -sSf | sh    # Rust
brew install cmake                     # for whisper.cpp
corepack enable && corepack prepare pnpm@11 --activate
```

In the repo:
```bash
pnpm install
bash scripts/fetch-sidecars.sh   # builds src-tauri/binaries/whisper-cli-aarch64-apple-darwin (once, ~2 min)
pnpm tauri dev                   # opens the app; the UI hot-reloads from localhost:3066
pnpm tauri build                 # .app + .dmg in src-tauri/target/release/bundle/
```

Notes:
- `pnpm tauri dev` runs `pnpm desktop:assets && pnpm dev` first, so MediaPipe files are ready.
- `pnpm tauri build` also runs `--prune-out` after `next build`. Afterwards `out/` has no demo clips. Run `pnpm build` again if you want to serve the web version from `out/`.
- Models download on first transcription into `~/Library/Application Support/space.atiqisrak.localclip/models/`. Delete files there to force a fresh download.
- To open DevTools in a dev build, right-click → Inspect Element.

## Try a CI build without building

1. Open the latest green run of **Desktop (macOS)**: https://github.com/atiqisrak/localclip/actions/workflows/desktop.yml
2. Download the `LocalClip-macos-arm64` artifact, unzip it and open the `.dmg`.
3. Drag LocalClip to Applications.
4. On first launch macOS blocks it, because the app is not notarized. Use one of these:
   - System Settings → Privacy & Security → **Open Anyway**
   - `xattr -dr com.apple.quarantine /Applications/LocalClip.app`

## Still to verify on a real Mac

Work through these in order, and tick them in DESKTOP-PLAN.md as you go.

1. **The app opens and the UI works.** The top bar should say **"Metal Ready"**.
2. **Samples load** from the website: posters, hover playback and "Analyze".
   - If they show as broken, check `isDesktop()` in `src/lib/backend/env.ts`. It relies on the `__TAURI_INTERNALS__` global.
3. **Your own file works offline:** turn Wi-Fi off after the model is downloaded, then run the whole pipeline.
4. **Transcription speed:** run a 30-min podcast with tiny.en and base.en in the app and in Chrome (web). Fill in the Benchmarks table in DESKTOP-PLAN.md.
5. **Word timing:** captions should line up with speech, within about ±80 ms of the web output.
6. **Export:** export 3 clips in both. Copy the `[export-bench] … realtime=…x` console lines into the Benchmarks table.
   - If the desktop app is more than 2× slower than realtime, plan the ffmpeg + VideoToolbox export path (D4).
7. **WebCodecs in WKWebView:** if export or decoding fails with "unsupported", note the macOS and Safari versions. Audio decoding needs WebCodecs `AudioDecoder` (Safari 26+).

CI cannot check speed: GitHub's Mac VMs show no Metal device in the log, so the smoke test (about 37 s for 4 s of audio) probably runs on the CPU.

## Release a version

1. Bump the version in all three places: `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`.
2. Merge to `main`.
3. Tag and push:
   ```bash
   git tag desktop-v0.1.0 && git push origin desktop-v0.1.0
   ```
4. CI builds and then publishes a GitHub Release with the `.dmg`, the Windows `-setup.exe`, both checksum files and the Gatekeeper and SmartScreen instructions.

## Updating pinned versions

| What | Where | How to get the new pin |
|---|---|---|
| whisper.cpp | `scripts/fetch-sidecars.sh` (`WHISPER_TAG`, `WHISPER_COMMIT`) | `gh api repos/ggml-org/whisper.cpp/releases/latest --jq .tag_name`, then `gh api repos/ggml-org/whisper.cpp/git/ref/tags/<tag>` (if `type` is `tag`, follow `git/tags/<sha>` to reach the commit) |
| Whisper models | `src-tauri/src/models.rs` (`sha256`, `size`) | `curl -s https://huggingface.co/api/models/ggerganov/whisper.cpp/tree/main` shows `lfs.oid` (SHA-256) and `size` |
| MediaPipe models | `scripts/desktop-assets.mjs` | Download the file, then `shasum -a 256` |
| MediaPipe wasm | comes from `node_modules/@mediapipe/tasks-vision` | Keep it in step with the CDN version in `src/lib/face-sampler.ts` |
| Tauri | `package.json` (`@tauri-apps/*`), `src-tauri/Cargo.toml` | `pnpm view @tauri-apps/cli version` |

After changing `fetch-sidecars.sh`, the CI sidecar cache key changes automatically.

## Troubleshooting

| Problem | Cause / fix |
|---|---|
| CI job cancelled in 1 s with "configuration … is not supported" | GitHub retired that runner image. Use `macos-latest` (it is arm64). |
| `whisper-cli` not found in dev | Run `bash scripts/fetch-sidecars.sh`. The binary is gitignored. |
| "Model … is not downloaded" | The download failed or was interrupted. A `.part` file may be left in the models folder; delete it and retry. |
| "Checksum mismatch" | Hugging Face changed the file. Re-pin it (see above). |
| ESLint reports errors in `public/mediapipe/` | That folder is generated and already ignored in `eslint.config.mjs`. Check the ignore is still there. |
| `pnpm exec vitest run` fails under Git Bash on Windows | Use `pnpm test`. |
| Samples fail in the app | They need internet. Also check `useSampleSrc()` and `isDesktop()`. |
| `.dmg` over 40 MB fails CI | Something large reached `out/`. Check `--prune-out` in `scripts/desktop-assets.mjs`. |

## Windows (D6)

Same Tauri app, built on `windows-latest` by `.github/workflows/desktop-windows.yml`.

| Part | How |
|---|---|
| Config | `src-tauri/tauri.windows.conf.json` is merged over `tauri.conf.json` on Windows: NSIS installer only, `icon.ico`, per-user install. |
| Sidecar | `scripts/fetch-sidecars.sh` builds whisper.cpp for `x86_64-pc-windows-msvc`: CPU, AVX2/FMA/F16C, static MSVC runtime, no OpenMP, so the exe needs no VC++ redistributable. Run it from Git Bash with Visual Studio Build Tools and CMake. |
| Web view | WebView2 (Chromium). WebGPU and WebCodecs should behave like Chrome. Not yet tested. |
| Models, cache | Come from Tauri's app-data and cache paths, so they land under `%APPDATA%` and `%LOCALAPPDATA%` (`space.atiqisrak.localclip`). |
| Label | The top bar says "CPU" on Windows and "Metal" on Mac (`computeLabel()`). |
| Release | A `desktop-v*` tag runs both workflows. Whichever finishes first creates the Release, the other attaches its files. Notes come from `.github/release-notes.md`. |
| Signing | None yet. SmartScreen warns on first run. Planned: apply to [SignPath Foundation](https://signpath.org/) (free for open source); the publisher would show as "SignPath Foundation". |

Run on a Windows PC: install Rust (MSVC toolchain), Visual Studio Build Tools (C++ workload), CMake and pnpm, then `bash scripts/fetch-sidecars.sh` and `pnpm tauri dev`.

**Nothing in the Windows build has been run yet.** It was written on a PC without Rust installed, so the first CI run is the first test. Expect to fix small things.

## Paste a link (D7)

Desktop only. The page calls these Rust commands (`src-tauri/src/ytdlp.rs`) through `src/lib/link/index.ts`:

| Command | What it does |
|---|---|
| `tools_status` / `ensure_tools(force)` | Is yt-dlp installed; download it (and the quickjs runtime) once, SHA-256 checked. `force` re-downloads yt-dlp. Stored under the app data folder in `tools/`. |
| `link_begin` | Reserves a job id and a folder in the app cache, so the page can cancel at any point. |
| `link_download(id, url, maxHeight)` | Runs yt-dlp. Pass 1 is the video (`v.*`); pass 2 is the audio (`a.*`), only when the video has none. Progress and the title come back over a channel. |
| `link_read(id, kind, offset, len)` | Raw bytes of a downloaded file, up to 16 MB at a time. |
| `link_discard(id)` | Kills a running download and deletes the job's folder. Safe to call twice. |

Then `fetchLink` reads the files into the page and, if there are two, joins them with `mergeAv` (packet copy, no re-encode) into one MP4.

Try the same thing by hand, without the app. The flags that matter:

```bash
yt-dlp --ignore-config --no-playlist --js-runtimes "quickjs:C:/path/to/qjs.exe" \
  -f "bv*[height<=720][vcodec^=avc1]/bv*[height<=720]/b[height<=720]/b" -o "v.%(ext)s" \
  --progress-template "download:PROG %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s" \
  --print "before_dl:TITLE %(title)s" --print "after_move:DONE %(acodec)s" --no-simulate -- "<link>"
```

`DONE none` means the video has no sound and the audio pass follows (`-f "ba[ext=m4a]/ba" -o "a.%(ext)s"`).

| Problem | Cause / fix |
|---|---|
| "Update the downloader and retry" appears | A site changed. The button re-downloads yt-dlp. If it still fails, try the link in yt-dlp on its own to see the real error. |
| "No supported JavaScript runtime" in yt-dlp output | The `--js-runtimes quickjs:<path>` path is wrong. On Windows pass a full path such as `C:/…/qjs.exe`; Git Bash rewrites `/c/…` paths. |
| Sign-in / "not a bot" errors | The site wants a login. Not supported yet; the user downloads in their browser and drops the file. |
| Title or file not found with non-English text | Check that `PYTHONUTF8=1` is still set in `run_pass`; the output file is found by scanning the job folder, not from a printed path. |

## Branches and PRs (2026-12-19)

| Branch | State |
|---|---|
| `desktop/d2-d4-native-app` | [PR #8](https://github.com/atiqisrak/localclip/pull/8) open to `main`. It includes the D1 commit, so the `desktop/d1-backend-seam` branch can be deleted once this merges. |
| `desktop/d1-backend-seam` | Contained in the branch above; no separate PR needed. |
| `docs/branch-naming` | [PR #9](https://github.com/atiqisrak/localclip/pull/9): the branch naming rule for CONTRIBUTING.md. |

Branch naming: `<type>/<short-kebab>` (`feat/`, `fix/`, `refactor/`, `docs/`, `chore/`, `ci/`). Plan work uses `desktop/dN-…`.

## Next steps

1. Do the Mac verification above and fill in the Benchmarks.
2. Decide D4 (ffmpeg export, or not) from the numbers.
3. D5:
   - Add a "Download for Mac" link on the landing page, shown only on macOS.
   - Add a model picker with sizes and delete.
   - Optionally add `small.en` (it needs a web-side id too).
4. Later options: Core ML encoder (Neural Engine), Swift Vision face detection, ffmpeg decoding for 2 h+ files.
