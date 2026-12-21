import { Channel, invoke } from '@tauri-apps/api/core';
import { mergeAv } from './merge';
import { describeLinkError, mimeFor, safeFileName } from './names';

/**
 * Paste-a-link (desktop app only). Rust runs yt-dlp on this computer and keeps
 * the files in the app cache; this module reads them into the page and joins
 * video and audio when the site served them separately. Loaded lazily, so the
 * web build never downloads it.
 */

export type LinkQuality = 480 | 720 | 1080;
export type LinkStage = 'setup' | 'video' | 'audio' | 'join' | 'load';
export interface LinkProgress {
  stage: LinkStage;
  /** 0..1; for 'join' it stays 0 (no progress available) */
  fraction: number;
}

/** The page holds the whole file in memory, so very large downloads are refused. */
const MAX_BYTES = 2 * 1024 ** 3;
const CHUNK = 8 << 20;

interface LinkResult {
  id: number;
  title: string;
  ext: string;
  videoSize: number;
  audioSize: number | null;
}

export class LinkError extends Error {
  readonly canUpdate: boolean;
  constructor(message: string, canUpdate: boolean) {
    super(message);
    this.name = 'LinkError';
    this.canUpdate = canUpdate;
  }
}

const abortError = () => new DOMException('Cancelled', 'AbortError');

function toLinkError(e: unknown): LinkError {
  if (e instanceof LinkError) return e;
  // Tauri rejects with the plain string returned by the Rust command
  const p = describeLinkError(e instanceof Error ? e.message : String(e));
  return new LinkError(p.message, p.canUpdate);
}

async function readFile(
  id: number,
  kind: 'video' | 'audio',
  size: number,
  signal: AbortSignal,
  onFraction: (f: number) => void,
): Promise<ArrayBuffer[]> {
  const parts: ArrayBuffer[] = [];
  for (let offset = 0; offset < size; offset += CHUNK) {
    if (signal.aborted) throw abortError();
    parts.push(await invoke<ArrayBuffer>('link_read', { id, kind, offset, len: Math.min(CHUNK, size - offset) }));
    onFraction(Math.min(1, (offset + CHUNK) / size));
  }
  return parts;
}

export async function fetchLink(
  url: string,
  quality: LinkQuality,
  onProgress: (p: LinkProgress) => void,
  signal: AbortSignal,
  opts: { forceUpdate?: boolean } = {},
): Promise<File> {
  if (signal.aborted) throw abortError();

  // 1. the downloader itself: fetched once, checksum-verified
  const { ready } = await invoke<{ ready: boolean }>('tools_status');
  if (!ready || opts.forceUpdate) {
    const ch = new Channel<number>();
    ch.onmessage = (fraction) => onProgress({ stage: 'setup', fraction });
    try {
      await invoke('ensure_tools', { force: !!opts.forceUpdate, onProgress: ch });
    } catch (e) {
      throw toLinkError(e);
    }
  }
  if (signal.aborted) throw abortError();

  // 2. download. The id comes first so Cancel works at any point.
  const id = await invoke<number>('link_begin');
  const onAbort = () => void invoke('link_discard', { id });
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    const ch = new Channel<{ stage: 'video' | 'audio'; fraction: number }>();
    ch.onmessage = (p) => onProgress(p);
    const res = await invoke<LinkResult>('link_download', { id, url, maxHeight: quality, onProgress: ch });

    if (res.videoSize + (res.audioSize ?? 0) > MAX_BYTES) {
      throw new LinkError('That video is too large to open in the app. Pick a lower quality and try again.', false);
    }

    // 3. into the page
    const total = res.videoSize + (res.audioSize ?? 0);
    const video = await readFile(id, 'video', res.videoSize, signal, (f) =>
      onProgress({ stage: 'load', fraction: (f * res.videoSize) / total }),
    );
    const audio =
      res.audioSize == null
        ? null
        : await readFile(id, 'audio', res.audioSize, signal, (f) =>
            onProgress({ stage: 'load', fraction: (res.videoSize + f * (res.audioSize ?? 0)) / total }),
          );

    // 4. video and audio came apart (YouTube above 360p): join them without re-encoding
    let blob: Blob;
    let ext = res.ext;
    if (audio) {
      onProgress({ stage: 'join', fraction: 0 });
      blob = await mergeAv(new Blob(video), new Blob(audio));
      ext = 'mp4';
    } else {
      blob = new Blob(video, { type: mimeFor(ext) });
    }
    return new File([blob], `${safeFileName(res.title)}.${ext}`, { type: mimeFor(ext) });
  } catch (e) {
    if (signal.aborted || String(e).includes('Cancelled')) throw abortError();
    throw toLinkError(e);
  } finally {
    signal.removeEventListener('abort', onAbort);
    void invoke('link_discard', { id }); // the bytes are in the page now (or we failed): drop the files
  }
}
