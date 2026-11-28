import type { Point } from '../../features/canvas/geometry';
const epsilon = 1e-9;
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const same = (a: Point, b: Point) => Math.abs(a.x - b.x) < epsilon && Math.abs(a.y - b.y) < epsilon;
const onSegment = (a: Point, b: Point, p: Point) =>
  Math.abs(cross(a, b, p)) < epsilon &&
  p.x >= Math.min(a.x, b.x) - epsilon &&
  p.x <= Math.max(a.x, b.x) + epsilon &&
  p.y >= Math.min(a.y, b.y) - epsilon &&
  p.y <= Math.max(a.y, b.y) + epsilon;
function intersects(a: Point, b: Point, c: Point, d: Point) {
  const abC = cross(a, b, c),
    abD = cross(a, b, d),
    cdA = cross(c, d, a),
    cdB = cross(c, d, b);
  return (
    (((abC > epsilon && abD < -epsilon) || (abC < -epsilon && abD > epsilon)) &&
      ((cdA > epsilon && cdB < -epsilon) || (cdA < -epsilon && cdB > epsilon))) ||
    onSegment(a, b, c) ||
    onSegment(a, b, d) ||
    onSegment(c, d, a) ||
    onSegment(c, d, b)
  );
}
/** Ear-clip a simple contour. Reject self-intersections and degenerate inputs. */
export function triangulatePolygon(input: Point[]): Point[][] | null {
  let points = input.filter((point, index) => index === 0 || !same(point, input[index - 1]));
  if (points.length > 1 && same(points[0], points[points.length - 1])) points = points.slice(0, -1);
  if (
    points.length < 3 ||
    points.length > 512 ||
    points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))
  )
    return null;
  let changed = true;
  while (changed && points.length > 3) {
    changed = false;
    for (let i = 0; i < points.length; i++) {
      const before = points[(i + points.length - 1) % points.length],
        current = points[i],
        after = points[(i + 1) % points.length];
      if (onSegment(before, after, current)) {
        points = points.filter((_, index) => index !== i);
        changed = true;
        break;
      }
    }
  }
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++) {
      if (j === i + 1 || (i === 0 && j === points.length - 1)) continue;
      if (
        intersects(
          points[i],
          points[(i + 1) % points.length],
          points[j],
          points[(j + 1) % points.length],
        )
      )
        return null;
    }
  const area = points.reduce((sum, p, index) => {
    const q = points[(index + 1) % points.length];
    return sum + p.x * q.y - q.x * p.y;
  }, 0);
  if (Math.abs(area) < epsilon) return null;
  const direction = Math.sign(area),
    remaining = points.map((_, index) => index),
    triangles: Point[][] = [];
  while (remaining.length > 3) {
    let clipped = false;
    for (let i = 0; i < remaining.length; i++) {
      const a = points[remaining[(i + remaining.length - 1) % remaining.length]],
        b = points[remaining[i]],
        c = points[remaining[(i + 1) % remaining.length]];
      if (cross(a, b, c) * direction <= epsilon) continue;
      const contains = remaining.some((index) => {
        const p = points[index];
        if (p === a || p === b || p === c) return false;
        return (
          cross(a, b, p) * direction >= -epsilon &&
          cross(b, c, p) * direction >= -epsilon &&
          cross(c, a, p) * direction >= -epsilon
        );
      });
      if (contains) continue;
      triangles.push([a, b, c]);
      remaining.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) return null;
  }
  triangles.push(remaining.map((index) => points[index]));
  return triangles;
}
