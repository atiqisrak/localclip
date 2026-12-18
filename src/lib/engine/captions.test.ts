import { describe, expect, it } from 'vitest';
import { activeChunkIndex, activeWordIndex, chunkWords } from './captions';

const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ text: `w${i}`, start: i, end: i + 1 }));

describe('captions', () => {
  it('chunks into 3-4 words with no orphan', () => {
    const sizes = chunkWords(mk(7)).map((c) => c.words.length);
    expect(sizes).toEqual([3, 4]);
    expect(chunkWords(mk(6)).map((c) => c.words.length)).toEqual([3, 3]);
  });
  it('finds active chunk and word', () => {
    const chunks = chunkWords(mk(6));
    expect(activeChunkIndex(chunks, 4.5)).toBe(1);
    expect(activeChunkIndex(chunks, 99)).toBe(-1);
    expect(activeWordIndex(chunks[0], 1.2)).toBe(1);
  });
});
