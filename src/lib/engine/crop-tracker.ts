import type { CropPoint, FaceBox, FaceSample } from '../types';

export interface CropOptions {
  videoW: number;
  videoH: number;
  fps: number;
  duration: number;
  /** horizontal drift ignored, fraction of video width */
  deadzone?: number;
  /** smoothing time constant in seconds (zero-phase, so it adds no lag) */
  tau?: number;
  /** faces count as a pair when smaller/larger width >= this */
  splitRatio?: number;
  /** user-locked speaker: x in source pixels. Crop follows the nearest face (or holds here if none). */
  lockCx?: number;
}

/**
 * Drop faces that are much flatter (less pixel texture) than another face in the same sample:
 * posters, cartoons and screens vs real people. A lone face is never dropped.
 */
export function dropFlatFaces(samples: FaceSample[], ratio = 0.6): FaceSample[] {
  return samples.map((s) => {
    const texs = s.faces.flatMap((f) => (f.tex === undefined ? [] : [f.tex]));
    if (texs.length < 2) return s;
    const max = Math.max(...texs);
    return { ...s, faces: s.faces.filter((f) => f.tex === undefined || f.tex >= max * ratio) };
  });
}

export function cropWidth(videoW: number, videoH: number): number {
  return Math.min(videoW, Math.round((videoH * 9) / 16));
}

const centerX = (f: FaceBox) => f.x + f.width / 2;

/** Target center + mode for one sample. Returns null when no faces. */
function targetFor(
  faces: FaceBox[],
  splitRatio: number,
): { cx: number; mode: 'single' | 'split' } | null {
  if (!faces.length) return null;
  const sorted = [...faces].sort((a, b) => b.width - a.width);
  const [a, b] = sorted;
  if (b && b.width / a.width >= splitRatio) {
    return { cx: (centerX(a) + centerX(b)) / 2, mode: 'split' };
  }
  return { cx: centerX(a), mode: 'single' };
}


/**
 * Active speaker per sample from mouth movement (jaw-open changes over ~1.2 s).
 * Faces are linked across samples by nearest centre; the camera only switches when another
 * face is clearly more active for two samples in a row. Returns the chosen face index per
 * sample, or null for samples without jaw data (caller falls back to the largest face).
 */
export function pickSpeakers(samples: FaceSample[], videoW: number, window = 1.2): (number | null)[] {
  type Track = { cx: number; hist: { t: number; jaw: number }[] };
  const tracks: Track[] = [];
  const link = (f: FaceBox, t: number): Track => {
    let best: Track | null = null;
    for (const tr of tracks) {
      if (Math.abs(tr.cx - centerX(f)) < 0.12 * videoW && (!best || Math.abs(tr.cx - centerX(f)) < Math.abs(best.cx - centerX(f)))) best = tr;
    }
    const tr = best ?? { cx: centerX(f), hist: [] };
    if (!best) tracks.push(tr);
    tr.cx = centerX(f);
    if (f.jaw !== undefined) tr.hist.push({ t, jaw: f.jaw });
    return tr;
  };
  const activity = (tr: Track, t: number) => {
    const h = tr.hist.filter((p) => p.t > t - window && p.t <= t);
    let sum = 0;
    for (let i = 1; i < h.length; i++) sum += Math.abs(h[i].jaw - h[i - 1].jaw);
    return h.length > 1 ? sum / (h.length - 1) : 0;
  };

  let current: Track | null = null;
  let challenger: Track | null = null;
  let streak = 0;
  return samples.map((s) => {
    if (!s.faces.length || s.faces.some((f) => f.jaw === undefined)) return null;
    const linked = s.faces.map((f) => link(f, s.t));
    if (!current || !linked.includes(current)) {
      const big = s.faces.reduce((a, b) => (b.width > a.width ? b : a));
      current = linked[s.faces.indexOf(big)];
      challenger = null;
      streak = 0;
    } else {
      const cur = activity(current, s.t);
      let best = current;
      let bestAct = cur;
      for (const tr of linked) {
        const a = activity(tr, s.t);
        if (a > bestAct) { best = tr; bestAct = a; }
      }
      if (best !== current && bestAct > cur * 1.5 + 0.015) {
        streak = challenger === best ? streak + 1 : 1;
        challenger = best;
        if (streak >= 2) { current = best; challenger = null; streak = 0; }
      } else {
        challenger = null;
        streak = 0;
      }
    }
    return linked.indexOf(current);
  });
}

/** Piecewise-linear value at each frame time; holds the first/last value outside the range. */
function resample(pts: { t: number; v: number }[], fps: number, frames: number, init: number): number[] {
  const out: number[] = [];
  let j = 0;
  for (let f = 0; f < frames; f++) {
    const t = f / fps;
    if (!pts.length) { out.push(init); continue; }
    while (j + 1 < pts.length && pts[j + 1].t <= t) j++;
    const a = pts[j];
    const b = pts[j + 1];
    if (t <= a.t || !b) out.push(a.v);
    else out.push(a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t));
  }
  return out;
}

/** 3-point median: drops single-sample detector glitches. */
function median3(pts: { t: number; v: number }[]): { t: number; v: number }[] {
  return pts.map((p, i) => {
    const w = [pts[Math.max(0, i - 1)].v, p.v, pts[Math.min(pts.length - 1, i + 1)].v].sort((a, b) => a - b);
    return { t: p.t, v: w[1] };
  });
}

/** Forward + backward EMA: smooth like a camera operator who anticipates the move (no lag). */
function zeroPhase(a: number[], fps: number, tau: number): number[] {
  if (a.length < 2) return a.slice();
  const k = 1 - Math.exp(-1 / (fps * tau));
  const f = a.slice();
  for (let i = 1; i < f.length; i++) f[i] = f[i - 1] + k * (a[i] - f[i - 1]);
  const b = f.slice();
  for (let i = b.length - 2; i >= 0; i--) b[i] = b[i + 1] + k * (f[i] - b[i + 1]);
  return b;
}

/** Hold still until the path leaves the band, then follow its edge. */
function deadband(a: number[], band: number): number[] {
  const out: number[] = [];
  let held = a[0] ?? 0;
  for (const v of a) {
    if (v - held > band) held = v - band;
    else if (held - v > band) held = v + band;
    out.push(held);
  }
  return out;
}

function smoothPath(pts: { t: number; v: number }[], fps: number, frames: number, init: number, band: number, tau: number) {
  return deadband(zeroPhase(resample(median3(pts), fps, frames, init), fps, tau), band);
}

/**
 * Smooth per-frame crop x from sparse face samples.
 * Deadzone holds position on small drift; EMA eases toward larger moves.
 */
export function trackCrop(samples: FaceSample[], opts: CropOptions): CropPoint[] {
  const { videoW, videoH, fps, duration } = opts;
  const deadzone = opts.deadzone ?? 0.04;
  const tau = opts.tau ?? 0.3;
  const splitRatio = opts.splitRatio ?? 0.7;
  const cw = cropWidth(videoW, videoH);
  const half = cw / 2;
  const clampC = (c: number) => Math.min(videoW - half, Math.max(half, c));

  const sorted = [...samples].sort((a, b) => a.t - b.t);
  const frames = Math.max(0, Math.floor(duration * fps));

  // Targets only where a face was seen (gaps hold the last position); mode follows the latest detection.
  const pts: { t: number; v: number }[] = [];
  const modes: { t: number; mode: 'single' | 'split' }[] = [];
  const speakers = opts.lockCx === undefined ? pickSpeakers(sorted, videoW) : [];
  let follow = opts.lockCx;
  for (const [i, s] of sorted.entries()) {
    if (follow !== undefined) {
      // locked: follow the face nearest the last known spot; no face nearby -> hold
      const near = s.faces
        .filter((f) => Math.abs(centerX(f) - follow!) < 0.15 * videoW)
        .sort((a, b) => Math.abs(centerX(a) - follow!) - Math.abs(centerX(b) - follow!))[0];
      if (!near) continue;
      follow = centerX(near);
      pts.push({ t: s.t, v: clampC(follow) });
      modes.push({ t: s.t, mode: 'single' });
      continue;
    }
    const tg = targetFor(s.faces, splitRatio);
    if (!tg) continue;
    const sp = speakers[i];
    if (sp !== null && s.faces[sp]) tg.cx = centerX(s.faces[sp]);
    pts.push({ t: s.t, v: clampC(tg.cx) });
    modes.push({ t: s.t, mode: tg.mode });
  }
  const path = smoothPath(pts, fps, frames, clampC(opts.lockCx ?? videoW / 2), deadzone * videoW, tau);

  const out: CropPoint[] = [];
  let mi = 0;
  let mode: 'single' | 'split' = 'single';
  for (let f = 0; f < frames; f++) {
    const t = f / fps;
    while (mi < modes.length && modes[mi].t <= t) mode = modes[mi++].mode;
    out.push({ t, x: clampC(path[f]) - half, mode });
  }
  return out;
}

export interface SplitPoint {
  t: number;
  /** left edge of the crop window for the left / right speaker, pixels */
  left: number;
  right: number;
}

/** Source region (w x h) for one half of a split 2-up layout (aspect 9:8). */
export function splitRegion(videoW: number, videoH: number): { w: number; h: number } {
  const w = Math.min(videoW, Math.round((videoH * 9) / 8));
  return { w, h: Math.round((w * 8) / 9) };
}

/**
 * Two independent smoothed crops, one per speaker (left-most / right-most face).
 * Returns null when fewer than two faces were ever seen (caller falls back to single).
 */
export function trackSplit(samples: FaceSample[], opts: CropOptions): SplitPoint[] | null {
  const { videoW, videoH, fps, duration } = opts;
  const deadzone = opts.deadzone ?? 0.04;
  const tau = opts.tau ?? 0.3;
  const { w } = splitRegion(videoW, videoH);
  const half = w / 2;
  const clampC = (c: number) => Math.min(videoW - half, Math.max(half, c));
  const sorted = [...samples].sort((a, b) => a.t - b.t);
  if (!sorted.some((s) => s.faces.length >= 2)) return null;

  const frames = Math.max(0, Math.floor(duration * fps));
  const L: { t: number; v: number }[] = [];
  const R: { t: number; v: number }[] = [];
  for (const s of sorted) {
    if (s.faces.length < 2) continue;
    const fs = [...s.faces].sort((a, b) => centerX(a) - centerX(b));
    L.push({ t: s.t, v: clampC(centerX(fs[0])) });
    R.push({ t: s.t, v: clampC(centerX(fs[fs.length - 1])) });
  }
  const l = smoothPath(L, fps, frames, clampC(videoW * 0.3), deadzone * videoW, tau);
  const r = smoothPath(R, fps, frames, clampC(videoW * 0.7), deadzone * videoW, tau);
  return l.map((v, f) => ({ t: f / fps, left: clampC(v) - half, right: clampC(r[f]) - half }));
}
