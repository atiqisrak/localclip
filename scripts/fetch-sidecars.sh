#!/usr/bin/env bash
# Build the whisper.cpp CLI (Metal, static) as a Tauri sidecar.
# macOS / Apple Silicon only. Pinned to a release tag AND its commit.
set -euo pipefail

WHISPER_TAG="v1.9.6"
WHISPER_COMMIT="96ec4d9823e9d0211944172da35f9f29134af990"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TRIPLE="$(rustc -vV | sed -n 's/^host: //p')"
OUT="$ROOT/src-tauri/binaries/whisper-cli-$TRIPLE"
STAMP="$OUT.version"

if [[ "$TRIPLE" != "aarch64-apple-darwin" ]]; then
  echo "fetch-sidecars: only aarch64-apple-darwin is supported (got $TRIPLE)" >&2
  exit 1
fi

if [[ -x "$OUT" && -f "$STAMP" && "$(cat "$STAMP")" == "$WHISPER_COMMIT" ]]; then
  echo "fetch-sidecars: whisper-cli $WHISPER_TAG already built"
  exit 0
fi

WORK="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/whisper.cpp-$WHISPER_TAG"
if [[ ! -d "$WORK/.git" ]]; then
  git clone --depth 1 --branch "$WHISPER_TAG" https://github.com/ggml-org/whisper.cpp "$WORK"
fi
HEAD="$(git -C "$WORK" rev-parse HEAD)"
if [[ "$HEAD" != "$WHISPER_COMMIT" ]]; then
  echo "fetch-sidecars: $WHISPER_TAG resolves to $HEAD, expected $WHISPER_COMMIT" >&2
  exit 1
fi

cmake -S "$WORK" -B "$WORK/build" \
  -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_OSX_DEPLOYMENT_TARGET=14.0 \
  -DBUILD_SHARED_LIBS=OFF \
  -DGGML_METAL=ON \
  -DGGML_METAL_EMBED_LIBRARY=ON \
  -DGGML_NATIVE=OFF \
  -DWHISPER_BUILD_TESTS=OFF \
  -DWHISPER_BUILD_SERVER=OFF
cmake --build "$WORK/build" --config Release -j "$(sysctl -n hw.ncpu)" --target whisper-cli

mkdir -p "$(dirname "$OUT")"
cp "$WORK/build/bin/whisper-cli" "$OUT"
chmod +x "$OUT"
echo "$WHISPER_COMMIT" > "$STAMP"
"$OUT" --version || true
echo "fetch-sidecars: built $OUT"
