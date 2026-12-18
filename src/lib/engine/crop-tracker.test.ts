import { describe, expect, it } from 'vitest';
import { cropWidth, dropFlatFaces, trackCrop } from './crop-tracker';
import type { FaceSample } from '../types';

const base = { videoW: 1920, videoH: 1080, fps: 30, duration: 10 };
const face = (cx: number, w = 200) => ({ x: cx - w / 2, y: 300, width: w, height: w });

describe('crop-tracker', () => {
  const cw = cropWidth(1920, 1080);

  it('holds still on a static speaker (jitter inside deadzone)', () => {
    const samples: FaceSample[] = Array.from({ length: 40 }, (_, i) => ({
      t: i * 0.25,
      faces: [face(960 + (i % 2 ? 40 : -40))],
    }));
    const xs = trackCrop(samples, base).map((p) => p.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBe(0);
  });

  it('never jumps more than 2% of videoW per frame and stays clamped', () => {
    const samples: FaceSample[] = [{ t: 0, faces: [face(960)] }, { t: 2, faces: [face(1800)] }];
    const pts = trackCrop(samples, base);
    for (let i = 1; i < pts.length; i++) {
      expect(Math.abs(pts[i].x - pts[i - 1].x)).toBeLessThanOrEqual(0.02 * 1920 + 1e-6);
    }
    pts.forEach((p) => {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1920 - cw);
    });
    expect(pts[pts.length - 1].x).toBeGreaterThan(pts[0].x);
  });

  it('uses split mode for two similar-width faces', () => {
    const pts = trackCrop([{ t: 0, faces: [face(600), face(1300, 190)] }], base);
    expect(pts[0].mode).toBe('split');
  });

  it('holds position when faces disappear', () => {
    const pts = trackCrop([{ t: 0, faces: [face(1500)] }, { t: 5, faces: [] }], base);
    expect(pts[pts.length - 1].x).toBeCloseTo(pts[Math.floor(5 * 30)].x, 0);
  });
});

import { splitRegion, trackSplit } from './crop-tracker';

describe('trackSplit', () => {
  const face = (cx: number) => ({ x: cx - 50, y: 100, width: 100, height: 100 });
  const opts = { videoW: 1920, videoH: 1080, fps: 10, duration: 5 };
  it('returns null with a single speaker', () => {
    expect(trackSplit([{ t: 0, faces: [face(900)] }], opts)).toBeNull();
  });
  it('tracks left and right speakers independently inside the frame', () => {
    const pts = trackSplit([{ t: 0, faces: [face(400), face(1500)] }], opts)!;
    const { w } = splitRegion(1920, 1080);
    expect(pts.length).toBe(50);
    for (const p of pts) {
      expect(p.left).toBeGreaterThanOrEqual(0);
      expect(p.right + w).toBeLessThanOrEqual(1920);
      expect(p.left).toBeLessThan(p.right);
    }
  });
});

import { pickSpeakers } from './crop-tracker';

describe('pickSpeakers', () => {
  const f = (cx: number, jaw: number) => ({ x: cx - 100, y: 300, width: 200, height: 200, jaw });
  it('switches to the face whose mouth moves, and ignores brief blips', () => {
    // 5 fps: left talks for 3 s, then right talks for 3 s
    const samples = Array.from({ length: 30 }, (_, i) => {
      const leftTalks = i < 15;
      const wob = i % 2 ? 0.5 : 0.05;
      return { t: i / 5, faces: [f(500, leftTalks ? wob : 0.05), f(1400, leftTalks ? 0.05 : wob)] };
    });
    const sp = pickSpeakers(samples, 1920);
    expect(sp[10]).toBe(0);
    expect(sp[29]).toBe(1);
  });
  it('returns null when there is no jaw data', () => {
    const s = [{ t: 0, faces: [{ x: 0, y: 0, width: 100, height: 100 }] }];
    expect(pickSpeakers(s, 1920)).toEqual([null]);
  });

});

describe('lock and poster filter', () => {
  const cw = cropWidth(1920, 1080);
  // poster-style large flat face in the middle + small real speaker on the right
  const poster = { ...face(880, 260), tex: 12 };
  const person = { ...face(1480, 120), tex: 40 };
  const two: FaceSample[] = Array.from({ length: 40 }, (_, i) => ({ t: i * 0.25, faces: [poster, person] }));

  it('dropFlatFaces removes a much flatter face but never a lone one', () => {
    expect(dropFlatFaces(two)[0].faces).toEqual([person]);
    expect(dropFlatFaces([{ t: 0, faces: [poster] }])[0].faces).toEqual([poster]);
  });

  it('lock follows the face nearest the locked x, ignoring a larger face elsewhere', () => {
    const free = trackCrop(two, base);
    const locked = trackCrop(two, { ...base, lockCx: 1500 });
    const mid = locked[locked.length - 1].x + cw / 2;
    expect(Math.abs(mid - 1480)).toBeLessThan(cw / 2); // centred near the person
    expect(locked[locked.length - 1].x).toBeGreaterThan(free[free.length - 1].x);
  });

  it('lock holds the clicked spot when no face is near it', () => {
    const pts = trackCrop([{ t: 0, faces: [face(300)] }], { ...base, lockCx: 1500 });
    expect(pts[pts.length - 1].x + cw / 2).toBeGreaterThan(1200);
  });
});
