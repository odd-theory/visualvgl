import { describe, expect, it } from 'vitest';
import { extendSquareLineCaps } from '../../../../src/application/features/canvas/strokeGeometry';

describe('square cap geometry', () => {
  it('extends both endpoints along their adjacent segments without mutating the input', () => {
    const points = [
      { x: 10, y: 10 },
      { x: 30, y: 10 },
      { x: 30, y: 30 },
    ];
    expect(extendSquareLineCaps(points, 8)).toEqual([
      { x: 6, y: 10 },
      { x: 30, y: 10 },
      { x: 30, y: 34 },
    ]);
    expect(points[0]).toEqual({ x: 10, y: 10 });
    expect(
      extendSquareLineCaps(
        [
          { x: 0, y: 0 },
          { x: 0, y: 0 },
        ],
        8,
      ),
    ).toBeNull();
  });
});
