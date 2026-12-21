#!/usr/bin/env bash
# Build the whisper.cpp CLI as a Tauri sidecar, pinned to a release tag AND its commit.
#   aarch64-apple-darwin     Metal, static
#   x86_64-pc-windows-msvc   CPU (AVX2), static runtime, no OpenMP. Run from Git Bash
#                            with Visual Studio Build Tools and CMake on PATH.
set -euo pipefail

WHISPER_TAG="v1.9.6"
WHISPER_COMMIT="96ec4d9823e9d0211944172da35f9f29134af990"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TRIPLE="$(rustc -vV | sed -n 's/^host: //p')"

case "$TRIPLE" in
  aarch64-apple-darwin)   EXT="" ;;
  x86_64-pc-windows-msvc) EXT=".exe" ;;
  *)
    echo "fetch-sidecars: unsupported host $TRIPLE (need aarch64-apple-darwin or x86_64-pc-windows-msvc)" >&2
    exit 1
    ;;
esac

OUT="$ROOT/src-tauri/binaries/whisper-cli-$TRIPLE$EXT"
STAMP="$OUT.version"

if [[ -f "$OUT" && -f "$STAMP" && "$(cat "$STAMP")" == "$WHISPER_COMMIT" ]]; then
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

COMMON=(
  -DBUILD_SHARED_LIBS=OFF
  -DGGML_NATIVE=OFF
  -DWHISPER_BUILD_TESTS=OFF
  -DWHISPER_BUILD_SERVER=OFF
)

if [[ "$TRIPLE" == "aarch64-apple-darwin" ]]; then
  cmake -S "$WORK" -B "$WORK/build" \
    -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_OSX_DEPLOYMENT_TARGET=14.0 \
    -DGGML_METAL=ON \
    -DGGML_METAL_EMBED_LIBRARY=ON \
    "${COMMON[@]}"
  JOBS="$(sysctl -n hw.ncpu)"
  BUILT="$WORK/build/bin/whisper-cli"
else
  # Static MSVC runtime and no OpenMP: the exe needs no VC++ redistributable.
  # AVX2/FMA/F16C: any x86-64 CPU from about 2013 on.
  cmake -S "$WORK" -B "$WORK/build" \
    -DCMAKE_POLICY_DEFAULT_CMP0091=NEW \
    -DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded \
    -DGGML_OPENMP=OFF \
    -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \
    "${COMMON[@]}"
  JOBS="${NUMBER_OF_PROCESSORS:-4}"
  BUILT="$WORK/build/bin/Release/whisper-cli.exe"
fi

cmake --build "$WORK/build" --config Release -j "$JOBS" --target whisper-cli

mkdir -p "$(dirname "$OUT")"
cp "$BUILT" "$OUT"
chmod +x "$OUT"
echo "$WHISPER_COMMIT" > "$STAMP"
"$OUT" --help >/dev/null 2>&1 || true
echo "fetch-sidecars: built $OUT"
