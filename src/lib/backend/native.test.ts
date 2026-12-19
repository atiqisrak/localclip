import { describe, expect, it } from 'vitest';
import { toPcm16 } from './native';

describe('toPcm16', () => {
  it('maps -1..1 to the full int16 range', () => {
    expect([...toPcm16(new Float32Array([0, 1, -1, 0.5]))]).toEqual([0, 32767, -32768, 16383]);
  });

  it('clips out-of-range samples', () => {
    expect([...toPcm16(new Float32Array([2, -3]))]).toEqual([32767, -32768]);
  });
});
