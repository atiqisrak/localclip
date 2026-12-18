import type { WordToken } from '../types';

export function formatSrtTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
}

/** Group words into cues of `perCue` words and render SRT text. */
export function toSrt(words: WordToken[], perCue = 4): string {
  const cues: string[] = [];
  for (let i = 0; i < words.length; i += perCue) {
    const g = words.slice(i, i + perCue);
    cues.push(
      `${cues.length + 1}\n${formatSrtTime(g[0].start)} --> ${formatSrtTime(g[g.length - 1].end)}\n${g.map((w) => w.text).join(' ')}\n`,
    );
  }
  return cues.join('\n');
}
