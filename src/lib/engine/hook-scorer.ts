import type { Clip, ScoreBreakdown, WordToken } from '../types';
import { meanEnergy, medianEnergy, type EnergyEnvelope } from './energy';

export interface ScorerOptions {
  minDur?: number;
  maxDur?: number;
  maxClips?: number;
  hookWindowSec?: number;
  deadAirSec?: number;
}

const DEFAULTS = { minDur: 20, maxDur: 55, maxClips: 5, hookWindowSec: 4, deadAirSec: 1.2 };

const HOOK_PHRASES = [
  'most people', 'secret', 'mistake', 'stop', 'never', 'wrong', 'myth',
  'nobody', 'everyone', 'actually', 'truth', 'biggest', 'why',
];
const SENTENCE_END = /[.?!]["')\]]*$/;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, '');

/** Index ranges [first, last] of words forming sentences. */
export function splitSentences(words: WordToken[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let start = 0;
  for (let i = 0; i < words.length; i++) {
    if (SENTENCE_END.test(words[i].text.trim()) || i === words.length - 1) {
      out.push([start, i]);
      start = i + 1;
    }
  }
  return out;
}

function hookScore(words: WordToken[], from: number, window: number): number {
  const early = words.filter((w) => w.start < from + window);
  const text = early.map((w) => w.text).join(' ');
  const t = ' ' + norm(text) + ' ';
  let hits = 0;
  if (text.includes('?')) hits++;
  if (/\d/.test(text)) hits++;
  if (/ you(r|'ll|'re)? /.test(t)) hits++;
  for (const p of HOOK_PHRASES) if (t.includes(` ${p} `)) hits++;
  return Math.min(40, hits * 13);
}

function paceScore(words: WordToken[]): number {
  const dur = words[words.length - 1].end - words[0].start;
  if (dur <= 0) return 0;
  const wps = words.length / dur;
  const dist = wps < 2.4 ? 2.4 - wps : wps > 3.8 ? wps - 3.8 : 0;
  return Math.max(0, 25 * (1 - dist / 1.5));
}

function deadAirPenalty(words: WordToken[], limit: number): number {
  let gaps = 0;
  for (let i = 1; i < words.length; i++) {
    if (words[i].start - words[i - 1].end > limit) gaps++;
  }
  return Math.min(30, gaps * 10);
}

export function scoreClip(
  words: WordToken[],
  energy?: EnergyEnvelope,
  opts: ScorerOptions = {},
): { score: number; breakdown: ScoreBreakdown } {
  const o = { ...DEFAULTS, ...opts };
  const start = words[0].start;
  const end = words[words.length - 1].end;
  const hook = hookScore(words, start, o.hookWindowSec);
  const pace = paceScore(words);
  let loudness = 0;
  if (energy) {
    const med = medianEnergy(energy);
    if (med > 0) {
      const ratio = meanEnergy(energy, start, end) / med;
      loudness = Math.min(1, Math.max(0, (ratio - 1) / 0.5)) * 25;
    }
  }
  const deadAir = deadAirPenalty(words, o.deadAirSec);
  const score = Math.max(0, Math.min(100, Math.round(hook + pace + loudness - deadAir)));
  return { score, breakdown: { hook, pace, loudness, deadAir } };
}

/** Top non-overlapping clips, sentence-aligned, within [minDur, maxDur]. */
export function findClips(
  words: WordToken[],
  energy?: EnergyEnvelope,
  opts: ScorerOptions = {},
): Clip[] {
  const o = { ...DEFAULTS, ...opts };
  const sentences = splitSentences(words);
  const candidates: Clip[] = [];

  for (let a = 0; a < sentences.length; a++) {
    const first = sentences[a][0];
    for (let b = a; b < sentences.length; b++) {
      const last = sentences[b][1];
      const dur = words[last].end - words[first].start;
      if (dur > o.maxDur) break;
      if (dur < o.minDur) continue;
      const slice = words.slice(first, last + 1);
      const { score, breakdown } = scoreClip(slice, energy, o);
      candidates.push({ start: slice[0].start, end: slice[slice.length - 1].end, score, breakdown, words: slice });
    }
  }

  candidates.sort((x, y) => y.score - x.score || x.start - y.start);
  const picked: Clip[] = [];
  for (const c of candidates) {
    if (picked.length >= o.maxClips) break;
    if (picked.every((p) => c.end <= p.start || c.start >= p.end)) picked.push(c);
  }
  return picked.sort((x, y) => x.start - y.start);
}
