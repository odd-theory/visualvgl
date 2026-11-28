import { describe, expect, it } from 'vitest';
import { triangulatePolygon } from '../../../../src/application/common/geometry/triangulate';
describe('polygon triangulation', () => {
  it('preserves area of concave polygons in either winding', () => {
    const p = [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 4 },
        { x: 2, y: 2 },
        { x: 0, y: 4 },
      ],
      area = (points: { x: number; y: number }[]) =>
        Math.abs(
          points.reduce((sum, a, i) => {
            const b = points[(i + 1) % points.length];
            return sum + a.x * b.y - b.x * a.y;
          }, 0),
        ) / 2;
    for (const points of [p, [...p].reverse()]) {
      const triangles = triangulatePolygon(points)!;
      expect(triangles).toHaveLength(3);
      expect(triangles.reduce((sum, t) => sum + area(t), 0)).toBeCloseTo(area(points));
    }
  });
  it('rejects self-intersecting and degenerate contours', () => {
    expect(
      triangulatePolygon([
        { x: 0, y: 0 },
        { x: 3, y: 3 },
        { x: 0, y: 3 },
        { x: 3, y: 0 },
      ]),
    ).toBeNull();
    expect(
      triangulatePolygon([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
      ]),
    ).toBeNull();
  });
});
