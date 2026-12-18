import { describe, expect, it } from 'vitest';
import { collapseRepeats } from './dedupe';
import type { WordToken } from '../types';

const toks = (s: string): WordToken[] => s.split(' ').map((text, i) => ({ text, start: i, end: i + 0.5 }));
const text = (w: WordToken[]) => w.map((x) => x.text).join(' ');

describe('collapseRepeats', () => {
  it('collapses single-word loops', () => {
    expect(text(collapseRepeats(toks('so the the the the end')))).toBe('so the end');
  });
  it('collapses multi-word loops', () => {
    expect(text(collapseRepeats(toks("a new world's new world's new world's new world's b")))).toBe("a new world's b");
  });
  it('keeps natural double repeats', () => {
    expect(text(collapseRepeats(toks('no no I said no')))).toBe('no no I said no');
  });
});
