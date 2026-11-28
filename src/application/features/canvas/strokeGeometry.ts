type Point = { x: number; y: number };

/** Extend the ends of a sampled polyline to approximate SVG square caps with LVGL butt caps. */
export function extendSquareLineCaps(points: Point[], width: number): Point[] | null {
  if (points.length < 2) return null;
  const start = points[0],
    end = points[points.length - 1];
  const first = points.slice(1).find((point) => point.x !== start.x || point.y !== start.y);
  const last = [...points]
    .slice(0, -1)
    .reverse()
    .find((point) => point.x !== end.x || point.y !== end.y);
  if (!first || !last) return null;
  const extension = Math.max(1, Math.round(width)) / 2;
  const move = (point: Point, neighbor: Point): Point => {
    const dx = point.x - neighbor.x,
      dy = point.y - neighbor.y;
    const length = Math.hypot(dx, dy);
    return {
      x: Math.round(point.x + (dx * extension) / length),
      y: Math.round(point.y + (dy * extension) / length),
    };
  };
  return points.map((point, index) =>
    index === 0 ? move(start, first) : index === points.length - 1 ? move(end, last) : point,
  );
}
