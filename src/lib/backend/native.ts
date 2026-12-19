import { Channel, invoke } from '@tauri-apps/api/core';
import type { WordToken } from '@/lib/types';
import type { Backend } from './types';
import { webBackend } from './web';

/** Samples per IPC message (~8 MB of 16-bit PCM). */
const CHUNK_SAMPLES = 4 << 20;

const abortError = () => new DOMException('Cancelled', 'AbortError');

export function toPcm16(f: Float32Array): Int16Array {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const s = Math.max(-1, Math.min(1, f[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/**
 * Desktop backend (Tauri, macOS). Transcription runs natively in whisper.cpp
 * with Metal; decode, face sampling and export reuse the web implementations
 * inside WKWebView (export is benchmarked in DESKTOP-PLAN.md D4).
 */
export const nativeBackend: Backend = {
  ...webBackend,
  kind: 'native',

  async transcribe(audio, model, ev, signal) {
    if (signal.aborted) throw abortError();

    // 1. model: download once, checksum-verified, then cached on disk
    const status = await invoke<{ present: boolean }>('model_status', { id: model });
    if (!status.present) {
      const progress = new Channel<number>();
      progress.onmessage = (f) => ev.model(f, `ggml-${model}.bin`);
      await invoke('ensure_model', { id: model, onProgress: progress });
    }
    ev.model(1);
    if (signal.aborted) throw abortError();

    // 2. stage audio in the app cache as 16-bit PCM, in chunks
    const job = await invoke<number>('audio_begin');
    const onAbort = () => void invoke('cancel_transcribe', { id: job });
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      for (let i = 0; i < audio.length; i += CHUNK_SAMPLES) {
        if (signal.aborted) throw abortError();
        const pcm = toPcm16(audio.subarray(i, i + CHUNK_SAMPLES));
        await invoke('audio_append', new Uint8Array(pcm.buffer), { headers: { 'x-job': String(job) } });
      }

      // 3. transcribe (progress 0..1 -> percent "chunks")
      const progress = new Channel<number>();
      progress.onmessage = (p) => ev.chunk(Math.round(p * 100), 100);
      return await invoke<WordToken[]>('transcribe', { id: job, model, onProgress: progress });
    } catch (e) {
      if (signal.aborted) throw abortError();
      void invoke('cancel_transcribe', { id: job }); // drop any staged audio

      throw e instanceof Error ? e : new Error(String(e));
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  },
};
