import { describe, expect, it } from 'vitest';
import { findClips, splitSentences } from './hook-scorer';
import type { WordToken } from '../types';

/** ~3 words/sec, sentences of 9 words ending in '.', every 5th sentence a hooky question. */
function transcript(totalSec: number): WordToken[] {
  const words: WordToken[] = [];
  let t = 0;
  let i = 0;
  while (t < totalSec) {
    const hooky = Math.floor(i / 9) % 5 === 0;
    const end = i % 9 === 8;
    const text = hooky && i % 9 === 0 ? 'Why' : `word${i}`;
    words.push({ text: end ? (hooky ? `${text}?` : `${text}.`) : text, start: t, end: t + 0.3 });
    t += 1 / 3;
    i++;
  }
  return words;
}

describe('hook-scorer', () => {
  const words = transcript(600);

  it('splits sentences on terminal punctuation', () => {
    const s = splitSentences(words);
    expect(words[s[0][1]].text).toMatch(/[.?]$/);
  });

  it('returns 3-5 clips, 20-55s, non-overlapping, sentence-aligned', () => {
    const clips = findClips(words);
    expect(clips.length).toBeGreaterThanOrEqual(3);
    expect(clips.length).toBeLessThanOrEqual(5);
    clips.forEach((c, i) => {
      expect(c.end - c.start).toBeGreaterThanOrEqual(20);
      expect(c.end - c.start).toBeLessThanOrEqual(55);
      expect(c.score).toBeGreaterThanOrEqual(0);
      expect(c.score).toBeLessThanOrEqual(100);
      expect(c.words[c.words.length - 1].text).toMatch(/[.?!]$/);
      if (i > 0) expect(c.start).toBeGreaterThanOrEqual(clips[i - 1].end);
    });
  });

  it('prefers clips opening with a hook', () => {
    const clips = findClips(words);
    expect(Math.max(...clips.map((c) => c.breakdown.hook))).toBeGreaterThan(0);
  });

  it('penalises dead air', () => {
    const gappy = words.map((w) => ({ ...w }));
    gappy.forEach((w, i) => {
      if (i % 20 === 0 && i > 0) { w.start += 2; w.end += 2; }
    });
    const clips = findClips(gappy);
    expect(clips.length).toBeGreaterThan(0);
    expect(clips.every((c) => c.breakdown.deadAir > 0)).toBe(true);
  });

  it('returns [] when transcript is too short', () => {
    expect(findClips(transcript(10))).toEqual([]);
  });
});
