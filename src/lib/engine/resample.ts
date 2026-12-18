/** Average planar channels into one mono channel. */
export function downmix(planes: Float32Array[]): Float32Array {
  if (planes.length === 1) return planes[0];
  const n = planes[0].length;
  const out = new Float32Array(n);
  for (const p of planes) for (let i = 0; i < n; i++) out[i] += p[i];
  const inv = 1 / planes.length;
  for (let i = 0; i < n; i++) out[i] *= inv;
  return out;
}

/**
 * Streaming linear resampler for mono audio. Feed chunks in order with
 * `push`; state carries across chunk boundaries so output has no seams.
 */
export class StreamResampler {
  private readonly step: number;
  private prev: number | null = null;
  /** Read position in the virtual buffer [prev, ...chunk]. */
  private pos = 0;

  constructor(inRate: number, outRate = 16000) {
    this.step = inRate / outRate;
  }

  push(chunk: Float32Array): Float32Array {
    if (chunk.length === 0) return new Float32Array(0);
    const hasPrev = this.prev !== null;
    const len = chunk.length + (hasPrev ? 1 : 0);
    const at = (i: number) =>
      hasPrev ? (i === 0 ? (this.prev as number) : chunk[i - 1]) : chunk[i];
    const out: number[] = [];
    let pos = this.pos;
    while (pos <= len - 1) {
      const i = Math.floor(pos);
      const f = pos - i;
      const a = at(i);
      const b = i + 1 < len ? at(i + 1) : a;
      out.push(a + (b - a) * f);
      pos += this.step;
    }
    this.pos = pos - (len - 1);
    this.prev = chunk[chunk.length - 1];
    return Float32Array.from(out);
  }
}

export function concatFloat32(parts: Float32Array[]): Float32Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Float32Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
