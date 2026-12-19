// Copy MediaPipe's wasm and face models into public/mediapipe/ so the desktop
// app works offline (the web app keeps loading them from the CDN).
// Models are pinned by SHA-256. Output is gitignored.
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'public', 'mediapipe');
const M = 'https://storage.googleapis.com/mediapipe-models';

const MODELS = [
  {
    file: 'face_landmarker.task',
    url: `${M}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
    sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff',
  },
  {
    file: 'blaze_face_short_range.tflite',
    url: `${M}/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite`,
    sha256: 'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f',
  },
];

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

// `--prune-out`: after `next build`, drop files the desktop app must not ship.
// Demo clips stream from the website (src/lib/samples.ts); the rest are
// gitignored local-only originals that exist on dev machines.
if (process.argv.includes('--prune-out')) {
  const dist = join(root, 'out');
  const drop = ['demo-clips', 'full-logo.png', 'icon-logo.png'];
  for (const f of await readdir(dist)) if (f.endsWith('.mp4')) drop.push(f);
  // onnxruntime wasm is only used by the browser Whisper worker; desktop uses whisper.cpp
  const media = join('_next', 'static', 'media');
  for (const f of await readdir(join(dist, media))) if (/^ort-wasm.*\.wasm$/.test(f)) drop.push(join(media, f));
  for (const f of drop) await rm(join(dist, f), { recursive: true, force: true });
  console.log(`desktop-assets: pruned out/ (${drop.join(', ')})`);
  process.exit(0);
}

await mkdir(out, { recursive: true });
// Only the classic variant: FilesetResolver.forVisionTasks(base) without the module flag.
const wasmSrc = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
await rm(join(out, 'wasm'), { recursive: true, force: true });
await mkdir(join(out, 'wasm'), { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) await cp(join(wasmSrc, f), join(out, 'wasm', f));

for (const m of MODELS) {
  const dest = join(out, m.file);
  if (existsSync(dest) && sha(await readFile(dest)) === m.sha256) continue;
  const res = await fetch(m.url);
  if (!res.ok) throw new Error(`desktop-assets: ${m.file}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha(buf);
  if (got !== m.sha256) throw new Error(`desktop-assets: checksum mismatch for ${m.file} (${got})`);
  await writeFile(dest, buf);
}
console.log('desktop-assets: public/mediapipe ready');
