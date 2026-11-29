import { describe, expect, it } from 'vitest';
import {
  wheelIndexFromDrag,
  wheelIndexFromValue,
} from '../../../../src/application/features/widgets/wheelSelection';

describe('wheel drag selection', () => {
  it('snaps symmetrically and clamps to existing options', () => {
    expect(wheelIndexFromDrag(1, -19, 38, 4)).toBe(2);
    expect(wheelIndexFromDrag(1, 19, 38, 4)).toBe(0);
    expect(wheelIndexFromDrag(1, -18, 38, 4)).toBe(1);
    expect(wheelIndexFromDrag(1, -1000, 38, 4)).toBe(3);
    expect(wheelIndexFromDrag(1, 1000, 38, 4)).toBe(0);
    expect(wheelIndexFromValue('not a number', 4)).toBe(0);
  });
});
