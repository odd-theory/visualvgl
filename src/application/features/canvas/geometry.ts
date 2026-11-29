import type { Element, PathNode } from '../../project/schema';

export type Point = { x: number; y: number };
export type CanvasTransform = {
  mode: 'move' | 'resize' | 'rotate';
  element: Element;
  start: Point;
  handle?: string;
  startAngle: number;
};
export type AlignmentGuide = { axis: 'x' | 'y'; position: number };

/** A pointer-down on an unselected layer replaces the previous selection atomically. */
export function moveSelectionMembers(
  elements: Element[],
  selectedIds: string[],
  clickedId: string,
): Element[] {
  const activeIds = selectedIds.includes(clickedId) ? new Set(selectedIds) : new Set([clickedId]);
  return elements.filter((element) => activeIds.has(element.id));
}

export function lineMetrics(element: Element) {
  const x1 = element.lineStartX ?? 0,
    y1 = element.lineStartY ?? 0,
    x2 = element.lineEndX ?? element.w,
    y2 = element.lineEndY ?? element.h,
    dx = x2 - x1,
    dy = y2 - y1;
  return {
    length: Math.hypot(dx, dy),
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    startX: x1,
    startY: y1,
    endX: x2,
    endY: y2,
  };
}
export function lineGeometryPatch(
  element: Element,
  options: { angle?: number; length?: number; curve?: number; start?: Point; end?: Point },
) {
  const current = lineMetrics(element),
    midX = (current.startX + current.endX) / 2,
    midY = (current.startY + current.endY) / 2;
  let start = options.start ?? { x: current.startX, y: current.startY },
    end = options.end ?? { x: current.endX, y: current.endY };
  if (options.angle !== undefined || options.length !== undefined) {
    const angle = ((options.angle ?? current.angle) * Math.PI) / 180,
      length = Math.max(1, options.length ?? current.length),
      dx = (Math.cos(angle) * length) / 2,
      dy = (Math.sin(angle) * length) / 2;
    start = { x: midX - dx, y: midY - dy };
    end = { x: midX + dx, y: midY + dy };
  }
  const curve = options.curve ?? element.lineCurve ?? 0,
    dx = end.x - start.x,
    dy = end.y - start.y,
    lineLength = Math.hypot(dx, dy) || 1,
    cx = (start.x + end.x) / 2 - (dy / lineLength) * curve,
    cy = (start.y + end.y) / 2 + (dx / lineLength) * curve;
  const extrema = (a: number, b: number, c: number) => {
    const denominator = a - 2 * b + c;
    if (denominator === 0) return [];
    const t = (a - b) / denominator;
    return t > 0 && t < 1 ? [t] : [];
  };
  const points = [0, 1, ...extrema(start.x, cx, end.x), ...extrema(start.y, cy, end.y)].map((t) => {
      const u = 1 - t;
      return {
        x: u * u * start.x + 2 * u * t * cx + t * t * end.x,
        y: u * u * start.y + 2 * u * t * cy + t * t * end.y,
      };
    }),
    pad = Math.max(1, element.strokeWidth / 2),
    minX = Math.min(...points.map((p) => p.x)) - pad,
    minY = Math.min(...points.map((p) => p.y)) - pad,
    maxX = Math.max(...points.map((p) => p.x)) + pad,
    maxY = Math.max(...points.map((p) => p.y)) + pad,
    originX = Math.floor(element.x + minX),
    originY = Math.floor(element.y + minY),
    width = Math.max(1, Math.ceil(element.x + maxX) - originX),
    height = Math.max(1, Math.ceil(element.y + maxY) - originY),
    angle = (element.rotation * Math.PI) / 180,
    centerDx = element.x + element.w / 2 - (originX + width / 2),
    centerDy = element.y + element.h / 2 - (originY + height / 2),
    shiftX = centerDx - (centerDx * Math.cos(angle) - centerDy * Math.sin(angle)),
    shiftY = centerDy - (centerDx * Math.sin(angle) + centerDy * Math.cos(angle));
  return {
    x: originX + shiftX,
    y: originY + shiftY,
    w: width,
    h: height,
    lineStartX: element.x + start.x - originX,
    lineStartY: element.y + start.y - originY,
    lineEndX: element.x + end.x - originX,
    lineEndY: element.y + end.y - originY,
    lineCurve: curve,
  };
}

/** Create smooth cubic Bézier nodes from a captured pen stroke. */
export function nodesFromPolyline(points: Point[]): PathNode[] {
  return points.map((point, index) => {
    const before = points[Math.max(0, index - 1)],
      after = points[Math.min(points.length - 1, index + 1)],
      dx = (after.x - before.x) / 6,
      dy = (after.y - before.y) / 6;
    return {
      x: point.x,
      y: point.y,
      inX: point.x - dx,
      inY: point.y - dy,
      outX: point.x + dx,
      outY: point.y + dy,
      smooth: true,
    };
  });
}

export type HandleMode = 'corner' | 'aligned' | 'mirrored';
/** Reverse a path without changing its shape, including its Bézier tangents. */
export function reversePathNodes(nodes: PathNode[]): PathNode[] {
  return [...nodes].reverse().map((node) => ({
    ...node,
    inX: node.outX,
    inY: node.outY,
    outX: node.inX,
    outY: node.inY,
  }));
}

/** Straighten the segment leaving an anchor while leaving the adjacent segments unchanged. */
export function straightenPathSegment(
  nodes: PathNode[],
  index: number,
  closed: boolean,
): PathNode[] {
  if (
    index < 0 ||
    index >= nodes.length ||
    nodes.length < 2 ||
    (!closed && index === nodes.length - 1)
  )
    return nodes;
  const next = (index + 1) % nodes.length;
  return nodes.map((node, i) => {
    if (i === index)
      return { ...node, outX: node.x, outY: node.y, smooth: false, handleMode: 'corner' };
    if (i === next)
      return { ...node, inX: node.x, inY: node.y, smooth: false, handleMode: 'corner' };
    return node;
  });
}

/** Set the relationship between a node's handles without moving its anchor. */
export function setNodeHandleMode(node: PathNode, mode: HandleMode): PathNode {
  const result = { ...node, handleMode: mode, smooth: mode !== 'corner' };
  if (mode === 'corner') return result;
  let dx = node.outX - node.x,
    dy = node.outY - node.y,
    length = Math.hypot(dx, dy);
  if (!length) {
    dx = node.x - node.inX;
    dy = node.y - node.inY;
    length = Math.hypot(dx, dy);
  }
  if (!length) return result;
  const incoming = mode === 'mirrored' ? length : Math.hypot(node.inX - node.x, node.inY - node.y);
  result.outX = node.x + dx;
  result.outY = node.y + dy;
  result.inX = node.x - (dx / length) * incoming;
  result.inY = node.y - (dy / length) * incoming;
  return result;
}

/** Drag a tangent; Alt breaks the pair and Shift snaps its angle. */
export function movePathHandle(
  node: PathNode,
  handle: 'in' | 'out',
  point: Point,
  options: { breakPair?: boolean; snap?: boolean } = {},
): PathNode {
  let dx = point.x - node.x,
    dy = point.y - node.y;
  if (options.snap) {
    const length = Math.hypot(dx, dy),
      angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
    dx = Math.cos(angle) * length;
    dy = Math.sin(angle) * length;
  }
  const mode = options.breakPair
    ? 'corner'
    : (node.handleMode ?? (node.smooth ? 'mirrored' : 'corner'));
  const result = { ...node, handleMode: mode, smooth: mode !== 'corner' };
  const length = Math.hypot(dx, dy),
    otherLength =
      mode === 'aligned'
        ? handle === 'in'
          ? Math.hypot(node.outX - node.x, node.outY - node.y)
          : Math.hypot(node.inX - node.x, node.inY - node.y)
        : length;
  const opposite = length ? otherLength / length : 0;
  if (handle === 'in') {
    result.inX = node.x + dx;
    result.inY = node.y + dy;
    if (mode !== 'corner' && length) {
      result.outX = node.x - dx * opposite;
      result.outY = node.y - dy * opposite;
    }
  } else {
    result.outX = node.x + dx;
    result.outY = node.y + dy;
    if (mode !== 'corner' && length) {
      result.inX = node.x - dx * opposite;
      result.inY = node.y - dy * opposite;
    }
  }
  return result;
}

/** Deterministically convert editable anchors and tangent handles into SVG path data. */
export function pathFromNodes(nodes: PathNode[], closed = false): string {
  if (!nodes.length) return '';
  let path = `M ${fmt(nodes[0].x)} ${fmt(nodes[0].y)}`;
  for (let i = 1; i < nodes.length; i++) {
    const prev = nodes[i - 1],
      next = nodes[i];
    path += ` C ${fmt(prev.outX)} ${fmt(prev.outY)} ${fmt(next.inX)} ${fmt(next.inY)} ${fmt(next.x)} ${fmt(next.y)}`;
  }
  if (closed && nodes.length > 1) {
    const last = nodes[nodes.length - 1],
      first = nodes[0];
    path += ` C ${fmt(last.outX)} ${fmt(last.outY)} ${fmt(first.inX)} ${fmt(first.inY)} ${fmt(first.x)} ${fmt(first.y)} Z`;
  }
  return path;
}
const fmt = (value: number) => Number(value.toFixed(3)).toString();

/** Converts a browser client point to design-pixel coordinates using the SVG viewport. */
export function clientToDesign(
  client: Point,
  rect: { left: number; top: number; width: number; height: number },
  display: { width: number; height: number },
): Point {
  return {
    x: ((client.x - rect.left) * display.width) / rect.width,
    y: ((client.y - rect.top) * display.height) / rect.height,
  };
}

/** Applies a pointer gesture to an immutable start geometry; no cumulative pointer drift. */
export function transformElement(
  gesture: CanvasTransform,
  current: Point,
  minSize = 4,
  constrain = false,
): Partial<Element> {
  const { element: e, start } = gesture,
    dx = current.x - start.x,
    dy = current.y - start.y;
  if (gesture.mode === 'move') return { x: Math.round(e.x + dx), y: Math.round(e.y + dy) };
  if (gesture.mode === 'rotate') {
    const next = Math.atan2(current.y - (e.y + e.h / 2), current.x - (e.x + e.w / 2));
    const raw = e.rotation + ((next - gesture.startAngle) * 180) / Math.PI;
    return { rotation: constrain ? Math.round(raw / 15) * 15 : Math.round(raw) };
  }
  const theta = (e.rotation * Math.PI) / 180,
    localDx = dx * Math.cos(theta) + dy * Math.sin(theta),
    localDy = -dx * Math.sin(theta) + dy * Math.cos(theta),
    handle = gesture.handle || 'se';
  let x = 0,
    y = 0,
    w = e.w,
    h = e.h;
  if (handle.includes('e')) w = Math.max(minSize, e.w + localDx);
  if (handle.includes('s')) h = Math.max(minSize, e.h + localDy);
  if (handle.includes('w')) {
    w = Math.max(minSize, e.w - localDx);
    x = e.w - w;
  }
  if (handle.includes('n')) {
    h = Math.max(minSize, e.h - localDy);
    y = e.h - h;
  }
  if (constrain) {
    const ratio = e.w / Math.max(minSize, e.h);
    if (handle.includes('e') || handle.includes('w')) {
      h = Math.max(minSize, w / ratio);
      y = (e.h - h) / 2;
    } else {
      w = Math.max(minSize, h * ratio);
      x = (e.w - w) / 2;
    }
    if (handle.includes('n')) y = e.h - h;
    if (handle.includes('s')) y = 0;
    if (handle.includes('w')) x = e.w - w;
    if (handle.includes('e')) x = 0;
  }
  const localCenterX = x + w / 2 - e.w / 2,
    localCenterY = y + h / 2 - e.h / 2;
  const centerDx = localCenterX * Math.cos(theta) - localCenterY * Math.sin(theta),
    centerDy = localCenterX * Math.sin(theta) + localCenterY * Math.cos(theta);
  const centerX = e.x + e.w / 2 + centerDx,
    centerY = e.y + e.h / 2 + centerDy;
  const line =
    e.type === 'line'
      ? {
          lineStartX: (((e.lineStartX ?? 0) - x) * w) / e.w,
          lineStartY: (((e.lineStartY ?? 0) - y) * h) / e.h,
          lineEndX: (((e.lineEndX ?? e.w) - x) * w) / e.w,
          lineEndY: (((e.lineEndY ?? e.h) - y) * h) / e.h,
        }
      : {};
  const polygon =
    e.type === 'polygon'
      ? {
          polygonPoints: (e.polygonPoints || []).map((point) => ({
            x: ((point.x - x) * w) / e.w,
            y: ((point.y - y) * h) / e.h,
          })),
        }
      : {};
  return {
    x: Math.round(centerX - w / 2),
    y: Math.round(centerY - h / 2),
    w: Math.round(w),
    h: Math.round(h),
    ...(e.type === 'path' ? { scaleX: (e.scaleX * w) / e.w, scaleY: (e.scaleY * h) / e.h } : {}),
    ...line,
    ...polygon,
  };
}

/** Snap a moving selection to display and peer edges/centers in device-pixel space. */
export function snapTranslation(
  moving: Element[],
  peers: Element[],
  delta: Point,
  display: { width: number; height: number } | null,
  threshold: number,
): { delta: Point; guides: AlignmentGuide[] } {
  if (!moving.length) return { delta, guides: [] };
  const bounds = {
    left: Math.min(...moving.map((e) => e.x)),
    top: Math.min(...moving.map((e) => e.y)),
    right: Math.max(...moving.map((e) => e.x + e.w)),
    bottom: Math.max(...moving.map((e) => e.y + e.h)),
  };
  const movingX = [bounds.left, (bounds.left + bounds.right) / 2, bounds.right],
    movingY = [bounds.top, (bounds.top + bounds.bottom) / 2, bounds.bottom];
  const targetsX = [
      ...(display ? [0, display.width / 2, display.width] : []),
      ...peers.flatMap((e) => [e.x, e.x + e.w / 2, e.x + e.w]),
    ],
    targetsY = [
      ...(display ? [0, display.height / 2, display.height] : []),
      ...peers.flatMap((e) => [e.y, e.y + e.h / 2, e.y + e.h]),
    ];
  const closest = (movingMarks: number[], targets: number[], offset: number) => {
    let best: { adjust: number; position: number } | undefined;
    for (const mark of movingMarks) {
      const projected = mark + offset;
      for (const target of targets) {
        const adjust = target - projected;
        if (Math.abs(adjust) <= threshold && (!best || Math.abs(adjust) < Math.abs(best.adjust)))
          best = { adjust, position: target };
      }
    }
    return best;
  };
  const x = closest(movingX, targetsX, delta.x),
    y = closest(movingY, targetsY, delta.y);
  return {
    delta: { x: delta.x + (x?.adjust || 0), y: delta.y + (y?.adjust || 0) },
    guides: [
      ...(x ? [{ axis: 'x' as const, position: x.position }] : []),
      ...(y ? [{ axis: 'y' as const, position: y.position }] : []),
    ],
  };
}

const lerpPoint = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
/** Split the closest cubic segment using de Casteljau, retaining the exact curve. */
export function insertPathNode(
  nodes: PathNode[],
  point: Point,
  closed = false,
  maxDistance = Infinity,
): { nodes: PathNode[]; index: number } | null {
  if (nodes.length < 2) return null;
  let best: { index: number; t: number; distance: number } | undefined;
  const count = nodes.length - 1 + (closed ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const a = nodes[i],
      b = nodes[(i + 1) % nodes.length];
    const distanceAt = (t: number) => {
      const u = 1 - t,
        x = u * u * u * a.x + 3 * u * u * t * a.outX + 3 * u * t * t * b.inX + t * t * t * b.x,
        y = u * u * u * a.y + 3 * u * u * t * a.outY + 3 * u * t * t * b.inY + t * t * t * b.y;
      return Math.hypot(point.x - x, point.y - y);
    };
    let sample = 0,
      sampleDistance = Infinity;
    for (let step = 0; step <= 100; step++) {
      const distance = distanceAt(step / 100);
      if (distance < sampleDistance) {
        sample = step;
        sampleDistance = distance;
      }
    }
    // Refine between neighboring samples, so hit testing does not depend on curve length.
    let lo = Math.max(0.0000001, (sample - 1) / 100),
      hi = Math.min(0.9999999, (sample + 1) / 100);
    for (let step = 0; step < 32; step++) {
      const left = lo + (hi - lo) / 3,
        right = hi - (hi - lo) / 3;
      if (distanceAt(left) <= distanceAt(right)) hi = right;
      else lo = left;
    }
    const t = (lo + hi) / 2,
      distance = distanceAt(t);
    if (!best || distance < best.distance) best = { index: i, t, distance };
  }
  if (!best || best.distance > maxDistance) return null;
  const next = nodes.map((node) => ({ ...node })),
    a = next[best.index],
    b = next[(best.index + 1) % next.length],
    t = best.t,
    p0 = { x: a.x, y: a.y },
    p1 = { x: a.outX, y: a.outY },
    p2 = { x: b.inX, y: b.inY },
    p3 = { x: b.x, y: b.y },
    q0 = lerpPoint(p0, p1, t),
    q1 = lerpPoint(p1, p2, t),
    q2 = lerpPoint(p2, p3, t),
    r0 = lerpPoint(q0, q1, t),
    r1 = lerpPoint(q1, q2, t),
    anchor = lerpPoint(r0, r1, t);
  a.outX = q0.x;
  a.outY = q0.y;
  b.inX = q2.x;
  b.inY = q2.y;
  const index = best.index + 1;
  next.splice(index, 0, {
    x: anchor.x,
    y: anchor.y,
    inX: r0.x,
    inY: r0.y,
    outX: r1.x,
    outY: r1.y,
    smooth: true,
    handleMode: 'aligned',
  });
  return { nodes: next, index };
}
/** Insert a vertex projected onto the nearest polygon edge. */
export function insertPolygonPoint(
  points: Point[],
  point: Point,
  maxDistance = Infinity,
): { points: Point[]; index: number } | null {
  if (points.length < 3) return null;
  let best: { index: number; point: Point; distance: number } | undefined;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length],
      dx = b.x - a.x,
      dy = b.y - a.y,
      length = dx * dx + dy * dy,
      t = length
        ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length))
        : 0,
      projection = { x: a.x + t * dx, y: a.y + t * dy },
      distance = Math.hypot(point.x - projection.x, point.y - projection.y);
    if (!best || distance < best.distance) best = { index: i + 1, point: projection, distance };
  }
  if (!best || best.distance > maxDistance) return null;
  const next = points.map((item) => ({ ...item }));
  next.splice(best.index, 0, best.point);
  return { points: next, index: best.index };
}
