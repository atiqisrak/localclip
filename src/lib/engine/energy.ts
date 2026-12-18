export interface EnergyEnvelope {
  bucketSec: number;
  /** RMS per bucket */
  values: number[];
}

/** RMS envelope over fixed-size buckets (default 250 ms). */
export function computeEnergy(
  samples: Float32Array,
  sampleRate: number,
  bucketSec = 0.25,
): EnergyEnvelope {
  const size = Math.max(1, Math.round(bucketSec * sampleRate));
  const values: number[] = [];
  for (let i = 0; i < samples.length; i += size) {
    const end = Math.min(i + size, samples.length);
    let sum = 0;
    for (let j = i; j < end; j++) sum += samples[j] * samples[j];
    values.push(Math.sqrt(sum / (end - i)));
  }
  return { bucketSec, values };
}

/** Mean RMS between two times (seconds). */
export function meanEnergy(env: EnergyEnvelope, start: number, end: number): number {
  const a = Math.max(0, Math.floor(start / env.bucketSec));
  const b = Math.min(env.values.length, Math.ceil(end / env.bucketSec));
  if (b <= a) return 0;
  let s = 0;
  for (let i = a; i < b; i++) s += env.values[i];
  return s / (b - a);
}

export function medianEnergy(env: EnergyEnvelope): number {
  if (!env.values.length) return 0;
  const s = [...env.values].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}
