import { describe, expect, it } from 'vitest';
import { computeEnergy, meanEnergy, medianEnergy } from './energy';

describe('energy', () => {
  it('computes 250ms RMS buckets', () => {
    const sr = 1000;
    const s = new Float32Array(1000).fill(0.5);
    s.fill(0, 500);
    const env = computeEnergy(s, sr);
    expect(env.values).toHaveLength(4);
    expect(env.values[0]).toBeCloseTo(0.5);
    expect(env.values[3]).toBe(0);
    expect(meanEnergy(env, 0, 0.5)).toBeCloseTo(0.5);
    expect(medianEnergy(env)).toBeCloseTo(0.5);
  });
});
