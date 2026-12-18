import { activeChunkIndex, activeWordIndex, chunkWords } from '../engine/captions';
import type { CaptionChunk, CropPoint, WordToken } from '../types';
import type { SplitPoint } from '../engine/crop-tracker';
import { splitRegion } from '../engine/crop-tracker';

export type CaptionStyle = 'hormozi' | 'editorial' | 'terminal';
type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
type Src = CanvasImageSource & { width?: number; height?: number };

/** Draw the 9:16 crop (or split 2-up) of `src` into a w x h canvas. `srcW/srcH` are the source dimensions. */
export function drawFrame(
  ctx: Ctx,
  src: Src,
  srcW: number,
  srcH: number,
  w: number,
  h: number,
  rel: number,
  crop: { single: CropPoint[]; split: SplitPoint[] | null; fps: number; cw: number },
) {
  const i = Math.max(0, Math.floor(rel * crop.fps));
  if (crop.split?.length) {
    const p = crop.split[Math.min(crop.split.length - 1, i)];
    const r = splitRegion(srcW, srcH);
    const hh = Math.floor(h / 2);
    ctx.drawImage(src, p.left, 0, r.w, r.h, 0, 0, w, hh);
    ctx.drawImage(src, p.right, 0, r.w, r.h, 0, hh, w, h - hh);
    return;
  }
  const pts = crop.single;
  const x = pts.length ? pts[Math.min(pts.length - 1, i)].x : (srcW - crop.cw) / 2;
  ctx.drawImage(src, x, 0, crop.cw, srcH, 0, 0, w, h);
}

function layoutLines(ctx: Ctx, words: string[], maxW: number, gap: number, padX: number): string[][] {
  const lines: string[][] = [[]];
  let cur = 0;
  for (const word of words) {
    const ww = ctx.measureText(word).width + padX * 2;
    if (lines[lines.length - 1].length && cur + gap + ww > maxW) {
      lines.push([]);
      cur = 0;
    }
    lines[lines.length - 1].push(word);
    cur += (cur ? gap : 0) + ww;
  }
  return lines;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Caption chunk active at `t` (absolute clip-time), lower third at y = 72 %. */
export function drawCaptions(ctx: Ctx, chunks: CaptionChunk[], t: number, style: CaptionStyle, w: number, h: number) {
  const idx = activeChunkIndex(chunks, t);
  if (idx < 0) return;
  const chunk = chunks[idx];
  const active = activeWordIndex(chunk, t);
  const u = w / 1080;

  const cfg = {
    hormozi: { size: 88 * u, font: `800 ${88 * u}px Inter, "Arial Black", system-ui, sans-serif`, upper: true, pad: 14 * u },
    editorial: { size: 70 * u, font: `600 ${70 * u}px Georgia, "Times New Roman", serif`, upper: false, pad: 8 * u },
    terminal: { size: 56 * u, font: `500 ${56 * u}px "Cascadia Mono", Consolas, "Courier New", monospace`, upper: false, pad: 10 * u },
  }[style];

  ctx.font = cfg.font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const texts = chunk.words.map((wd: WordToken) => (cfg.upper ? wd.text.toUpperCase() : wd.text));
  const gap = 22 * u;
  const lineH = cfg.size * 1.28;
  const lines = layoutLines(ctx, texts, w * 0.86, gap, cfg.pad);
  const top = h * 0.72 - (lines.length * lineH) / 2;

  let wi = 0;
  lines.forEach((line, li) => {
    const widths = line.map((s) => ctx.measureText(s).width + cfg.pad * 2);
    const total = widths.reduce((a, b) => a + b, 0) + gap * (line.length - 1);
    let x = (w - total) / 2;
    const cy = top + li * lineH + lineH / 2;
    line.forEach((s, k) => {
      const on = wi === active;
      const ww = widths[k];
      if (style === 'hormozi') {
        if (on) {
          ctx.fillStyle = '#b8f233';
          roundRect(ctx, x, cy - cfg.size * 0.62, ww, cfg.size * 1.24, 18 * u);
          ctx.fill();
        }
        ctx.lineJoin = 'round';
        ctx.lineWidth = on ? 0 : 10 * u;
        ctx.strokeStyle = '#111';
        if (!on) ctx.strokeText(s, x + cfg.pad, cy);
        ctx.fillStyle = on ? '#111' : '#fff';
        ctx.fillText(s, x + cfg.pad, cy);
      } else if (style === 'editorial') {
        ctx.shadowColor = 'rgba(0,0,0,.65)';
        ctx.shadowBlur = 14 * u;
        ctx.fillStyle = '#fff';
        ctx.fillText(s, x + cfg.pad, cy);
        ctx.shadowBlur = 0;
        if (on) ctx.fillRect(x + cfg.pad, cy + cfg.size * 0.5, ww - cfg.pad * 2, 5 * u);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,.72)';
        roundRect(ctx, x, cy - cfg.size * 0.62, ww, cfg.size * 1.24, 8 * u);
        ctx.fill();
        if (on) {
          ctx.fillStyle = '#9dff6a';
          roundRect(ctx, x + 2 * u, cy - cfg.size * 0.58, ww - 4 * u, cfg.size * 1.16, 6 * u);
          ctx.fill();
        }
        ctx.fillStyle = on ? '#000' : '#9dff6a';
        ctx.fillText(s, x + cfg.pad, cy);
      }
      x += ww + gap;
      wi++;
    });
  });
}

export { chunkWords };
