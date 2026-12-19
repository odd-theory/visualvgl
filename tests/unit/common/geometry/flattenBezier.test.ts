import { describe, expect, it } from 'vitest';
import {
  flattenBezierPath,
  type BezierNode,
} from '../../../../src/application/common/geometry/flattenBezier';

const node = (x: number, y: number, inX = x, inY = y, outX = x, outY = y): BezierNode => ({
  x,
  y,
  inX,
  inY,
  outX,
  outY,
});

describe('flattenBezierPath', () => {
  it('keeps straight segments simple and subdivides curved segments', () => {
    expect(flattenBezierPath([node(0, 0), node(100, 0)], false)?.points).toHaveLength(2);
    const result = flattenBezierPath([node(0, 0, 0, 0, 0, 500), node(500, 0, 500, 500)], false);
    expect(result?.points.length).toBeGreaterThan(8);
    expect(result?.points.at(-1)).toEqual({ x: 500, y: 0 });
    expect(result?.depthLimited).toBe(false);
  });

  it('retains collinear curves that overshoot their endpoints', () => {
    const result = flattenBezierPath([node(0, 0, 0, 0, 200, 0), node(10, 0, 200, 0)], false);
    expect(Math.max(...result!.points.map((point) => point.x))).toBeGreaterThan(100);
  });

  it('closes contours and respects its point budget deterministically', () => {
    const nodes = [node(0, 0, 0, 0, 0, 500), node(500, 0, 500, 500), node(250, 250)];
    const result = flattenBezierPath(nodes, true, 10)!;
    expect(result.points.length).toBeLessThanOrEqual(10);
    expect(result.points.at(-1)).toEqual(result.points[0]);
    expect(result.tolerance).toBeGreaterThan(0.35);
    expect(flattenBezierPath(nodes, true, 10)).toEqual(result);
  });

  it('rejects invalid geometry and impossible budgets', () => {
    expect(flattenBezierPath([node(0, 0), node(Infinity, 0)], false)).toBeNull();
    expect(flattenBezierPath([node(0, 0), node(1, 1)], true, 2)).toBeNull();
  });
});
