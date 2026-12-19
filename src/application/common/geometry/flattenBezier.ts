export type BezierPoint = { x: number; y: number };
export type BezierNode = {
  x: number;
  y: number;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
};

const midpoint = (a: BezierPoint, b: BezierPoint): BezierPoint => ({
  x: a.x / 2 + b.x / 2,
  y: a.y / 2 + b.y / 2,
});
const distanceToLine = (point: BezierPoint, a: BezierPoint, b: BezierPoint) => {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = Math.hypot(dx, dy);
  if (!length) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(
    0,
    Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (length * length)),
  );
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
};

/** Flatten cubic segments with a bounded output budget, increasing tolerance when necessary. */
export function flattenBezierPath(
  nodes: BezierNode[],
  closed: boolean,
  maxPoints = 4096,
): { points: BezierPoint[]; tolerance: number; depthLimited: boolean } | null {
  if (
    nodes.length < 2 ||
    maxPoints < nodes.length + (closed ? 1 : 0) ||
    nodes.some((node) =>
      Object.values(node).some((value) => !Number.isFinite(value) || Math.abs(value) > 2000000000),
    )
  )
    return null;
  const count = nodes.length - 1 + (closed ? 1 : 0);
  for (let tolerance = 0.35; tolerance <= 22938; tolerance *= 2) {
    const points: BezierPoint[] = [{ x: nodes[0].x, y: nodes[0].y }];
    let overflow = false;
    let depthLimited = false;
    const subdivide = (
      a: BezierPoint,
      b: BezierPoint,
      c: BezierPoint,
      d: BezierPoint,
      depth: number,
    ) => {
      if (overflow) return;
      const flatness = Math.max(distanceToLine(b, a, d), distanceToLine(c, a, d));
      if (depth >= 12 || flatness <= tolerance) {
        if (depth >= 12 && flatness > tolerance) depthLimited = true;
        if (points.length >= maxPoints) {
          overflow = true;
          return;
        }
        points.push(d);
        return;
      }
      const ab = midpoint(a, b),
        bc = midpoint(b, c),
        cd = midpoint(c, d),
        abbc = midpoint(ab, bc),
        bccd = midpoint(bc, cd),
        center = midpoint(abbc, bccd);
      subdivide(a, ab, abbc, center, depth + 1);
      subdivide(center, bccd, cd, d, depth + 1);
    };
    for (let i = 0; i < count && !overflow; i++) {
      const a = nodes[i % nodes.length],
        b = nodes[(i + 1) % nodes.length];
      subdivide(
        { x: a.x, y: a.y },
        { x: a.outX, y: a.outY },
        { x: b.inX, y: b.inY },
        { x: b.x, y: b.y },
        0,
      );
    }
    if (!overflow) return { points, tolerance, depthLimited };
  }
  return null;
}
