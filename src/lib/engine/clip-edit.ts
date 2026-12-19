import type { Clip, WordToken } from '../types';
import type { EnergyEnvelope } from './energy';
import { scoreClip } from './hook-scorer';

/** Shortest clip a trim may produce, seconds. */
export const MIN_CLIP_S = 3;
const EPS = 1e-3;

/** Words lying fully inside [start, end]. */
export function wordsIn(words: WordToken[], start: number, end: number): WordToken[] {
  return words.filter((w) => w.start >= start - EPS && w.end <= end + EPS);
}

/**
 * Trim a clip to a requested [start, end], snapped to word boundaries so
 * captions never cut a word in half. The result stays inside [lo, hi]
 * (neighbouring clips / file bounds), lasts at least MIN_CLIP_S, and is rescored.
 * Returns the original clip when no valid trim exists.
 */
export function trimClip(
  clip: Clip,
  words: WordToken[],
  start: number,
  end: number,
  bounds: { lo: number; hi: number },
  energy?: EnergyEnvelope,
): Clip {
  const pool = wordsIn(words, bounds.lo, bounds.hi);
  if (!pool.length) return clip;

  const nearest = (cands: WordToken[], key: 'start' | 'end', t: number) =>
    cands.reduce<WordToken | null>((b, w) => (!b || Math.abs(w[key] - t) < Math.abs(b[key] - t) ? w : b), null);

  const first = nearest(pool.filter((w) => w.start <= end - MIN_CLIP_S), 'start', start);
  if (!first) return clip;
  const last = nearest(pool.filter((w) => w.end >= first.start + MIN_CLIP_S), 'end', end);
  if (!last) return clip;

  const slice = wordsIn(pool, first.start, last.end);
  if (!slice.length) return clip;
  const { score, breakdown } = scoreClip(slice, energy);
  return { start: first.start, end: last.end, score, breakdown, words: slice };
}

/**
 * Replace the text of one word (matched by its timing). Empty text removes it.
 * Returns a new array; the input is not mutated.
 */
export function editWord(words: WordToken[], target: Pick<WordToken, 'start' | 'end'>, text: string): WordToken[] {
  const t = text.trim();
  const out: WordToken[] = [];
  for (const w of words) {
    if (w.start === target.start && w.end === target.end) {
      if (t) out.push({ ...w, text: t });
    } else out.push(w);
  }
  return out;
}

/** Re-derive every clip's words from the (edited) global word list, keeping timing and score. */
export function refreshClipWords(clips: Clip[], words: WordToken[]): Clip[] {
  return clips.map((c) => ({ ...c, words: wordsIn(words, c.start, c.end) }));
}
