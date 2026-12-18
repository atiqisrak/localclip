import type { CaptionChunk, WordToken } from '../types';

/** Group words into chunks of `size` words (default 3; last chunk may be shorter, merged if a single orphan). */
export function chunkWords(words: WordToken[], size = 3): CaptionChunk[] {
  const chunks: CaptionChunk[] = [];
  for (let i = 0; i < words.length; i += size) {
    const g = words.slice(i, i + size);
    chunks.push({ words: g, start: g[0].start, end: g[g.length - 1].end });
  }
  // avoid a 1-word orphan tail when merging stays within 4 words
  const n = chunks.length;
  if (n >= 2 && chunks[n - 1].words.length === 1 && chunks[n - 2].words.length < 4) {
    const last = chunks.pop()!;
    const prev = chunks[chunks.length - 1];
    prev.words = [...prev.words, ...last.words];
    prev.end = last.end;
  }
  return chunks;
}

/** Index of the chunk active at time t, or -1. */
export function activeChunkIndex(chunks: CaptionChunk[], t: number): number {
  return chunks.findIndex((c) => t >= c.start && t < c.end);
}

/** Index of the active word within a chunk at time t, or -1. */
export function activeWordIndex(chunk: CaptionChunk, t: number): number {
  let idx = -1;
  for (let i = 0; i < chunk.words.length; i++) {
    if (chunk.words[i].start <= t) idx = i;
  }
  return idx;
}
