import { describe, expect, it } from 'vitest';
import { StreamResampler, concatFloat32, downmix } from './resample';

function sine(rate: number, secs: number, hz = 220) {
  const a = new Float32Array(Math.floor(rate * secs));
  for (let i = 0; i < a.length; i++) a[i] = Math.sin((2 * Math.PI * hz * i) / rate);
  return a;
}

describe('downmix', () => {
  it('averages channels', () => {
    const m = downmix([new Float32Array([1, 0]), new Float32Array([0, 1])]);
    expect(Array.from(m)).toEqual([0.5, 0.5]);
  });
});

describe('StreamResampler', () => {
  it('produces ~outRate samples per second of input', () => {
    const out = new StreamResampler(48000).push(sine(48000, 2));
    expect(Math.abs(out.length - 32000)).toBeLessThanOrEqual(2);
  });

  it('chunked output matches one-shot output', () => {
    const input = sine(44100, 1.5);
    const whole = new StreamResampler(44100).push(input);
    const r = new StreamResampler(44100);
    const parts: Float32Array[] = [];
    for (let i = 0; i < input.length; i += 1000) parts.push(r.push(input.subarray(i, i + 1000)));
    const chunked = concatFloat32(parts);
    expect(Math.abs(chunked.length - whole.length)).toBeLessThanOrEqual(1);
    const n = Math.min(whole.length, chunked.length);
    for (let i = 0; i < n; i++) expect(chunked[i]).toBeCloseTo(whole[i], 5);
  });

  it('is identity at equal rates', () => {
    const input = sine(16000, 0.1);
    const out = new StreamResampler(16000).push(input);
    expect(out.length).toBe(input.length);
    expect(out[50]).toBeCloseTo(input[50], 6);
  });
});
