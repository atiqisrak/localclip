/// <reference lib="webworker" />
import { installDevLog } from '@/lib/devlog';
import { pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import type { WordToken, WorkerMessage } from '@/lib/types';
import { hasWebGPU } from '@/lib/support';

installDevLog('whisper');

export type WhisperModel = 'tiny.en' | 'base.en' | 'tiny';

export interface WhisperRequest {
  type: 'transcribe';
  audio: Float32Array; // 16 kHz mono
  model?: WhisperModel;
}

const post = (m: WorkerMessage) => self.postMessage(m);
const CHUNK_S = 30;
const STRIDE_S = 5;

let cached: { key: string; asr: AutomaticSpeechRecognitionPipeline } | null = null;

async function getPipeline(model: WhisperModel) {
  const webgpu = await hasWebGPU();
  const key = `${model}:${webgpu}`;
  console.info('loading model', key);
  if (cached?.key === key) return cached.asr;
  const asr = (await pipeline('automatic-speech-recognition', `onnx-community/whisper-${model}_timestamped`, {
    device: webgpu ? 'webgpu' : 'wasm',
    // WebGPU: fp32 encoder (quantised encoders are inaccurate), q4 decoder. WASM: q8.
    dtype: webgpu
      ? { encoder_model: 'fp32', decoder_model_merged: 'q4' }
      : 'q8',
    progress_callback: (p: { status?: string; file?: string; progress?: number }) => {
      if (p.status === 'progress' && p.file) {
        post({ type: 'model-download-progress', file: p.file, progress: (p.progress ?? 0) / 100 });
      }
    },
  })) as unknown as AutomaticSpeechRecognitionPipeline;
  console.info('model ready', key);
  cached = { key, asr };
  return asr;
}

self.onmessage = async (e: MessageEvent<WhisperRequest>) => {
  if (e.data.type !== 'transcribe') return;
  console.info('transcribe start', (e.data.audio.length / 16000) | 0, 's audio, model', e.data.model ?? 'tiny.en');
  try {
    const asr = await getPipeline(e.data.model ?? 'tiny.en');
    const total = Math.max(1, Math.ceil(e.data.audio.length / 16000 / (CHUNK_S - STRIDE_S)));
    post({ type: 'transcribing-chunk', index: 0, total });
    const out = (await asr(e.data.audio, {
      return_timestamps: 'word',
      chunk_length_s: CHUNK_S,
      stride_length_s: STRIDE_S,
      // transformers.js reports chunk progress through this callback
      chunk_callback: (() => {
        let i = 0;
        return () => { console.info('chunk', i + 1, '/', total); post({ type: 'transcribing-chunk', index: ++i, total }); };
      })(),
    } as never)) as { chunks?: { text: string; timestamp: [number, number | null] }[] };

    const words: WordToken[] = (out.chunks ?? [])
      .map((c) => ({
        text: c.text.trim(),
        start: c.timestamp[0],
        end: c.timestamp[1] ?? c.timestamp[0],
      }))
      .filter((w) => w.text.length > 0);
    console.info('transcribe done', words.length, 'words');
    post({ type: 'done', words });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
