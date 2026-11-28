import { describe, expect, it } from 'vitest';
import { clamp } from '../../../src/application/common/numbers';
describe('clamp', () => {
  it('constrains values to inclusive bounds', () => {
    expect(clamp(-2, 0, 10)).toBe(0);
    expect(clamp(4, 0, 10)).toBe(4);
    expect(clamp(12, 0, 10)).toBe(10);
  });
});
