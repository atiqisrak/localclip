import type { WordToken } from '../types';

const norm = (w: WordToken) => w.text.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');

/**
 * Whisper sometimes falls into a repetition loop ("new world's new world's new world's ...").
 * Collapse any n-gram (1..8 words) repeated 3+ times back-to-back down to a single copy.
 */
export function collapseRepeats(words: WordToken[], maxN = 8, minReps = 3): WordToken[] {
  let out = words;
  for (let n = maxN; n >= 1; n--) {
    const res: WordToken[] = [];
    let i = 0;
    while (i < out.length) {
      let reps = 1;
      if (i + n <= out.length) {
        const gram = out.slice(i, i + n).map(norm);
        while (
          i + (reps + 1) * n <= out.length &&
          out.slice(i + reps * n, i + (reps + 1) * n).every((w, k) => norm(w) === gram[k])
        ) {
          reps++;
        }
      }
      if (reps >= minReps) {
        res.push(...out.slice(i, i + n));
        i += reps * n;
      } else {
        res.push(out[i]);
        i++;
      }
    }
    out = res;
  }
  return out;
}
