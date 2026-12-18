/// <reference lib="webworker" />
import { installDevLog } from '@/lib/devlog';
import {
  ALL_FORMATS,
  AudioSampleSink,
  AudioSampleSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  type WrappedCanvas,
  getFirstEncodableAudioCodec,
} from 'mediabunny';
import { chunkWords } from '@/lib/engine/captions';
import { drawCaptions, drawFrame, type CaptionStyle } from '@/lib/render/draw';
import type { SplitPoint } from '@/lib/engine/crop-tracker';
import type { CropPoint, WordToken } from '@/lib/types';

installDevLog('render');

export interface RenderRequest {
  type: 'render';
  file: Blob;
  start: number;
  end: number;
  words: WordToken[];
  style: CaptionStyle;
  /** 1080 or 720 (output width) */
  width: 1080 | 720;
  crop: { single: CropPoint[]; split: SplitPoint[] | null; fps: number; cw: number };
}

export type RenderMessage =
  | { type: 'progress'; fraction: number }
  | { type: 'done'; buffer: ArrayBuffer }
  | { type: 'error'; message: string };

const post = (m: RenderMessage, transfer: Transferable[] = []) =>
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, transfer);

const OUT_FPS = 30;

async function render(req: RenderRequest) {
  const W = req.width;
  const H = Math.round((W * 16) / 9);
  const input = new Input({ source: new BlobSource(req.file), formats: ALL_FORMATS });
  const vTrack = await input.getPrimaryVideoTrack();
  if (!vTrack) throw new Error('No video track in this file.');
  const srcW = vTrack.displayWidth;
  const srcH = vTrack.displayHeight;
  const aTrack = await input.getPrimaryAudioTrack();

  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable in worker.');

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const vSource = new CanvasSource(canvas, { codec: 'avc', bitrate: W === 1080 ? 6_000_000 : 3_500_000, keyFrameInterval: 2 });
  output.addVideoTrack(vSource, { frameRate: OUT_FPS });

  let aSource: AudioSampleSource | null = null;
  if (aTrack) {
    const codec = await getFirstEncodableAudioCodec(['aac', 'opus'], {
      numberOfChannels: Math.min(2, aTrack.numberOfChannels),
      sampleRate: aTrack.sampleRate,
    });
    if (codec) {
      aSource = new AudioSampleSource({ codec, bitrate: QUALITY_HIGH });
      output.addAudioTrack(aSource);
    }
  }
  await output.start();

  const chunks = chunkWords(req.words);
  const duration = req.end - req.start;
  const total = Math.max(1, Math.floor(duration * OUT_FPS));
  const sink = new CanvasSink(vTrack, { poolSize: 2 });
  const stamps = (function* () {
    for (let i = 0; i < total; i++) yield req.start + i / OUT_FPS;
  })();

  let i = 0;
  let last: WrappedCanvas | null = null;
  for await (const frame of sink.canvasesAtTimestamps(stamps)) {
    const f: WrappedCanvas | null = frame ?? last;
    last = f;
    const rel = i / OUT_FPS;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    if (f) drawFrame(ctx, f.canvas, srcW, srcH, W, H, rel, req.crop);
    drawCaptions(ctx, chunks, req.start + rel, req.style, W, H);
    await vSource.add(rel, 1 / OUT_FPS);
    if (i % 5 === 0) post({ type: 'progress', fraction: (i / total) * (aSource ? 0.9 : 1) });
    i++;
  }
  vSource.close();

  if (aTrack && aSource) {
    const asink = new AudioSampleSink(aTrack);
    for await (const raw of asink.samples(req.start, req.end)) {
      let s = raw;
      const rel = raw.timestamp - req.start;
      if (rel < 0) {
        const skip = Math.round(-rel * raw.sampleRate);
        if (skip >= raw.numberOfFrames) {
          raw.close();
          continue;
        }
        s = raw.trim(skip);
        raw.close();
      }
      s.setTimestamp(Math.max(0, s.timestamp - req.start));
      await aSource.add(s);
      s.close();
    }
    aSource.close();
  }
  await output.finalize();
  const buf = (output.target as BufferTarget).buffer;
  if (!buf) throw new Error('Encoder produced no output.');
  post({ type: 'progress', fraction: 1 });
  post({ type: 'done', buffer: buf }, [buf]);
}

self.onmessage = (e: MessageEvent<RenderRequest>) => {
  if (e.data.type !== 'render') return;
  render(e.data).catch((err) => post({ type: 'error', message: err instanceof Error ? err.message : String(err) }));
};
