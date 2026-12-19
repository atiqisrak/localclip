import { describe, expect, it } from 'vitest';
import type { Clip, WordToken } from '../types';
import { editWord, MIN_CLIP_S, refreshClipWords, trimClip, wordsIn } from './clip-edit';

// one word every 0.5 s, each 0.4 s long: w0 [0, 0.4], w1 [0.5, 0.9], ...
const words: WordToken[] = Array.from({ length: 60 }, (_, i) => ({ text: `w${i}`, start: i * 0.5, end: i * 0.5 + 0.4 }));
const clipOf = (a: number, b: number): Clip => ({
  start: words[a].start,
  end: words[b].end,
  score: 50,
  breakdown: { hook: 0, pace: 0, loudness: 0, deadAir: 0 },
  words: words.slice(a, b + 1),
});

describe('wordsIn', () => {
  it('keeps only words fully inside the range', () => {
    expect(wordsIn(words, 1, 2.4).map((w) => w.text)).toEqual(['w2', 'w3', 'w4']);
  });
});

describe('trimClip', () => {
  const bounds = { lo: 0, hi: 30 };

  it('snaps start to a word start and end to a word end', () => {
    const c = trimClip(clipOf(4, 40), words, 3.12, 15.07, bounds);
    expect(c.start).toBe(3); // w6 start
    expect(c.end).toBeCloseTo(14.9); // w29 end
    expect(c.words[0].text).toBe('w6');
    expect(c.words.at(-1)!.text).toBe('w29');
  });

  it('never goes shorter than MIN_CLIP_S', () => {
    const c = trimClip(clipOf(4, 40), words, 10, 10.2, bounds);
    expect(c.end - c.start).toBeGreaterThanOrEqual(MIN_CLIP_S);
  });

  it('stays inside neighbour bounds', () => {
    const c = trimClip(clipOf(10, 30), words, 0, 29, { lo: 4, hi: 16 });
    expect(c.start).toBeGreaterThanOrEqual(4);
    expect(c.end).toBeLessThanOrEqual(16);
  });

  it('rescores the trimmed clip', () => {
    const c = trimClip(clipOf(4, 40), words, 5, 12, bounds);
    expect(c.score).not.toBe(50);
  });

  it('returns the clip unchanged when nothing fits', () => {
    const orig = clipOf(4, 10);
    expect(trimClip(orig, words, 0, 1, { lo: 100, hi: 120 })).toBe(orig);
  });
});

describe('editWord', () => {
  it('replaces text by timing without mutating input', () => {
    const out = editWord(words, words[3], ' hello ');
    expect(out[3].text).toBe('hello');
    expect(words[3].text).toBe('w3');
    expect(out).toHaveLength(words.length);
  });

  it('removes the word when text is empty', () => {
    const out = editWord(words, words[3], '  ');
    expect(out).toHaveLength(words.length - 1);
    expect(out.some((w) => w.text === 'w3')).toBe(false);
  });

  it('refreshClipWords carries edits into clips', () => {
    const edited = editWord(words, words[5], 'five');
    const [c] = refreshClipWords([clipOf(4, 8)], edited);
    expect(c.words.map((w) => w.text)).toEqual(['w4', 'five', 'w6', 'w7', 'w8']);
  });
});
