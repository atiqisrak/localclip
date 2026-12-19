// Copy MediaPipe's wasm and face models into public/mediapipe/ so the desktop
// app works offline (the web app keeps loading them from the CDN).
// Models are pinned by SHA-256. Output is gitignored.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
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

await mkdir(out, { recursive: true });
await cp(join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm'), join(out, 'wasm'), { recursive: true });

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
