import { describe, expect, it } from 'vitest';
import { formatSrtTime, toSrt } from './srt';

describe('srt', () => {
  it('formats timestamps', () => {
    expect(formatSrtTime(0)).toBe('00:00:00,000');
    expect(formatSrtTime(3661.5)).toBe('01:01:01,500');
  });
  it('numbers cues and groups words', () => {
    const words = Array.from({ length: 5 }, (_, i) => ({ text: `w${i}`, start: i, end: i + 0.9 }));
    const out = toSrt(words, 4);
    expect(out).toBe('1\n00:00:00,000 --> 00:00:03,900\nw0 w1 w2 w3\n\n2\n00:00:04,000 --> 00:00:04,900\nw4\n');
  });
});
