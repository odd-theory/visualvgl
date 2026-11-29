import { describe, expect, it } from 'vitest';
import {
  clientToDesign,
  insertPathNode,
  insertPolygonPoint,
  lineGeometryPatch,
  lineMetrics,
  movePathHandle,
  moveSelectionMembers,
  nodesFromPolyline,
  pathFromNodes,
  reversePathNodes,
  setNodeHandleMode,
  straightenPathSegment,
  transformElement,
} from '../../../../src/application/features/canvas/geometry';
import { starterProject } from '../../../../src/application/project/schema';

const element = () =>
  structuredClone(starterProject.screens[0].elements.find((e) => e.type === 'button')!);

describe('vector geometry', () => {
  it('straightens a selected Bézier segment without moving the other handles', () => {
    const nodes = [
      { x: 0, y: 0, inX: -2, inY: 1, outX: 3, outY: 8, smooth: true },
      { x: 10, y: 5, inX: 8, inY: 9, outX: 14, outY: 2, smooth: true },
      { x: 20, y: 5, inX: 18, inY: 5, outX: 22, outY: 5, smooth: false },
    ];
    const result = straightenPathSegment(nodes, 0, false);
    expect(result[0]).toMatchObject({ inX: -2, inY: 1, outX: 0, outY: 0, handleMode: 'corner' });
    expect(result[1]).toMatchObject({ inX: 10, inY: 5, outX: 14, outY: 2, handleMode: 'corner' });
    expect(result[2]).toEqual(nodes[2]);
    expect(straightenPathSegment(nodes, 2, false)).toBe(nodes);
    expect(straightenPathSegment(nodes, 2, true)[0]).toMatchObject({ inX: 0, inY: 0 });
  });
  it('reverses path direction without changing Bézier control points', () => {
    const nodes = [
      { x: 0, y: 0, inX: -2, inY: 0, outX: 3, outY: 8, smooth: false },
      { x: 10, y: 5, inX: 8, inY: 9, outX: 14, outY: 2, smooth: true },
    ];
    const reversed = reversePathNodes(nodes);
    expect(pathFromNodes(reversed)).toBe('M 10 5 C 8 9 3 8 0 0');
    expect(reversePathNodes(reversed)).toEqual(nodes);
    expect(pathFromNodes(reversePathNodes(reversed), true)).toBe(pathFromNodes(nodes, true));
  });
  it('supports independent and angle-snapped Bézier handles', () => {
    const node = { x: 10, y: 20, inX: 5, inY: 20, outX: 15, outY: 20, smooth: true };
    expect(movePathHandle(node, 'out', { x: 20, y: 25 }, { breakPair: true })).toEqual({
      ...node,
      outX: 20,
      outY: 25,
      smooth: false,
      handleMode: 'corner',
    });
    const snapped = movePathHandle(node, 'out', { x: 20, y: 21 }, { snap: true });
    expect(snapped.outY).toBeCloseTo(20);
    expect(snapped.inY).toBeCloseTo(20);
    expect(snapped.outX - 10).toBeCloseTo(10 - snapped.inX);
    expect(node.outX).toBe(15);
  });
  it('keeps aligned handle lengths independent and mirrors symmetric handles', () => {
    const node = { x: 0, y: 0, inX: -4, inY: 0, outX: 10, outY: 0, smooth: true };
    const aligned = setNodeHandleMode(node, 'aligned');
    const moved = movePathHandle(aligned, 'out', { x: 0, y: 20 });
    expect(moved.inX).toBeCloseTo(0);
    expect(moved.inY).toBeCloseTo(-4);
    expect(moved.outY).toBe(20);
    const mirrored = movePathHandle(setNodeHandleMode(node, 'mirrored'), 'out', { x: 0, y: 20 });
    expect(mirrored.inY).toBeCloseTo(-20);
    expect(setNodeHandleMode(node, 'corner')).toMatchObject({
      smooth: false,
      handleMode: 'corner',
    });
  });
  it('splits a Bézier segment without changing its curve', () => {
    const nodes = [
      { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 100, smooth: false },
      { x: 100, y: 0, inX: 100, inY: 100, outX: 100, outY: 0, smooth: false },
    ];
    const result = insertPathNode(nodes, { x: 50, y: 75 }, false, 1)!;
    expect(result.index).toBe(1);
    expect(result.nodes).toHaveLength(3);
    expect(result.nodes[1].x).toBeCloseTo(50);
    expect(result.nodes[1].y).toBeCloseTo(75);
    expect(result.nodes[0].outY).toBeCloseTo(50);
    expect(result.nodes[2].inY).toBeCloseTo(50);
    expect(nodes[0].outY).toBe(100);
    expect(insertPathNode(nodes, { x: 500, y: 500 }, false, 5)).toBeNull();
  });
  it('finds points between coarse samples on long Bézier segments', () => {
    const nodes = [
      { x: 0, y: 0, inX: 0, inY: 0, outX: 3000, outY: 0, smooth: false },
      { x: 9000, y: 0, inX: 6000, inY: 0, outX: 9000, outY: 0, smooth: false },
    ];
    const result = insertPathNode(nodes, { x: 4545, y: 0 }, false, 1);
    expect(result).not.toBeNull();
    expect(result!.nodes[1].x).toBeCloseTo(4545, 1);
  });
  it('inserts polygon vertices on the nearest edge including the closing edge', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    const result = insertPolygonPoint(points, { x: 48, y: 52 }, 5)!;
    expect(result.index).toBe(3);
    expect(result.points[3]).toEqual({ x: 50, y: 50 });
    expect(points).toHaveLength(3);
  });
  it('maps pointer coordinates through browser zoom to design pixels', () => {
    expect(
      clientToDesign(
        { x: 350, y: 250 },
        { left: 100, top: 50, width: 500, height: 500 },
        { width: 480, height: 480 },
      ),
    ).toEqual({ x: 240, y: 192 });
  });
  it('does not move an element for a click with no pointer displacement', () => {
    const e = element(),
      op = { mode: 'move' as const, element: e, start: { x: 42, y: 42 }, startAngle: 0 };
    expect(transformElement(op, { x: 42, y: 42 })).toEqual({ x: e.x, y: e.y });
  });
  it('resizes from a west handle while keeping the opposite edge fixed', () => {
    const e = element(),
      op = {
        mode: 'resize' as const,
        element: e,
        start: { x: 0, y: 0 },
        handle: 'w',
        startAngle: 0,
      };
    const result = transformElement(op, { x: 20, y: 0 });
    expect(result.w).toBe(e.w - 20);
    expect((result.x || 0) + (result.w || 0)).toBe(e.x + e.w);
  });
  it('keeps line and polygon geometry attached to the opposite resize edge', () => {
    for (const shape of [
      {
        ...element(),
        type: 'line' as const,
        x: 0,
        y: 0,
        w: 100,
        h: 100,
        lineStartX: 0,
        lineStartY: 0,
        lineEndX: 100,
        lineEndY: 100,
      },
      {
        ...element(),
        type: 'polygon' as const,
        x: 0,
        y: 0,
        w: 100,
        h: 100,
        polygonPoints: [
          { x: 0, y: 0 },
          { x: 100, y: 100 },
        ],
      },
    ]) {
      const resized = transformElement(
        { mode: 'resize', element: shape, start: { x: 0, y: 0 }, handle: 'nw', startAngle: 0 },
        { x: 20, y: 20 },
      );
      expect(resized).toMatchObject({ x: 20, y: 20, w: 80, h: 80 });
      if (shape.type === 'line') expect(resized).toMatchObject({ lineEndX: 80, lineEndY: 80 });
      else expect(resized.polygonPoints?.[1]).toEqual({ x: 80, y: 80 });
    }
  });
  it('resizes rotated shapes in their local coordinate system', () => {
    const e = { ...element(), rotation: 90 },
      op = {
        mode: 'resize' as const,
        element: e,
        start: { x: 0, y: 0 },
        handle: 'e',
        startAngle: Math.PI / 2,
      };
    const result = transformElement(op, { x: 0, y: 20 });
    expect(result.w).toBe(e.w + 20);
  });
  it('converts editable path anchors and tangent handles to deterministic cubic SVG data', () => {
    const nodes = nodesFromPolyline([
      { x: 0, y: 0 },
      { x: 30, y: 45 },
      { x: 90, y: 20 },
    ]);
    expect(nodes).toHaveLength(3);
    expect(nodes[1].smooth).toBe(true);
    expect(pathFromNodes(nodes)).toContain(' C ');
    expect(pathFromNodes(nodes, true)).toMatch(/ Z$/);
    expect(pathFromNodes(nodes)).toBe(pathFromNodes(nodes));
  });
  it('captures only the clicked layer when pointer-down replaces a previous multi-selection', () => {
    const elements = structuredClone(starterProject.screens[0].elements);
    expect(
      moveSelectionMembers(elements, ['el-title', 'el-arc'], 'el-btn').map((item) => item.id),
    ).toEqual(['el-btn']);
    expect(
      moveSelectionMembers(elements, ['el-title', 'el-arc'], 'el-arc').map((item) => item.id),
    ).toEqual(['el-title', 'el-arc']);
  });
  it('keeps angle, length, and curve editable while resizing line bounds around the rendered curve', () => {
    const line = {
      ...element(),
      type: 'line' as const,
      w: 100,
      h: 3,
      lineStartX: 0,
      lineStartY: 1,
      lineEndX: 100,
      lineEndY: 1,
      lineCurve: 0,
      strokeWidth: 4,
    };
    const patch = lineGeometryPatch(line, { angle: 90, length: 100, curve: 20 }),
      changed = { ...line, ...patch },
      metrics = lineMetrics(changed);
    expect(metrics.angle).toBeCloseTo(90);
    expect(metrics.length).toBeCloseTo(100);
    expect(changed.h).toBeGreaterThan(40);
    expect(changed.lineCurve).toBe(20);
  });
  it('keeps line endpoints stationary while recalculating fractional curve bounds', () => {
    const line = {
      ...element(),
      type: 'line' as const,
      x: 13.4,
      y: 27.7,
      w: 120,
      h: 80,
      lineStartX: 3.2,
      lineStartY: 4.1,
      lineEndX: 108.6,
      lineEndY: 64.3,
      lineCurve: 28.7,
      strokeWidth: 3,
    };
    let current = line;
    for (let i = 0; i < 12; i++) current = { ...current, ...lineGeometryPatch(current, {}) };
    expect(current.x + current.lineStartX).toBeCloseTo(line.x + line.lineStartX, 8);
    expect(current.y + current.lineStartY).toBeCloseTo(line.y + line.lineStartY, 8);
    expect(current.x + current.lineEndX).toBeCloseTo(line.x + line.lineEndX, 8);
    expect(current.y + current.lineEndY).toBeCloseTo(line.y + line.lineEndY, 8);
    const dx = current.lineEndX - current.lineStartX,
      dy = current.lineEndY - current.lineStartY,
      length = Math.hypot(dx, dy);
    const cx = (current.lineStartX + current.lineEndX) / 2 - (dy / length) * current.lineCurve;
    const cy = (current.lineStartY + current.lineEndY) / 2 + (dx / length) * current.lineCurve;
    for (let i = 0; i <= 1000; i++) {
      const t = i / 1000,
        u = 1 - t;
      const x = u * u * current.lineStartX + 2 * u * t * cx + t * t * current.lineEndX;
      const y = u * u * current.lineStartY + 2 * u * t * cy + t * t * current.lineEndY;
      expect(x).toBeGreaterThanOrEqual(current.strokeWidth / 2 - 1e-8);
      expect(x).toBeLessThanOrEqual(current.w - current.strokeWidth / 2 + 1e-8);
      expect(y).toBeGreaterThanOrEqual(current.strokeWidth / 2 - 1e-8);
      expect(y).toBeLessThanOrEqual(current.h - current.strokeWidth / 2 + 1e-8);
    }
  });
  it('preserves the rendered endpoints of rotated lines when their bounds are recalculated', () => {
    const line = {
      ...element(),
      type: 'line' as const,
      x: 13.4,
      y: 27.7,
      w: 120,
      h: 80,
      rotation: 37,
      lineStartX: 3.2,
      lineStartY: 4.1,
      lineEndX: 108.6,
      lineEndY: 64.3,
      lineCurve: 28.7,
      strokeWidth: 3,
    };
    const rendered = (item: typeof line, x: number, y: number) => {
      const angle = (item.rotation * Math.PI) / 180,
        dx = x - item.w / 2,
        dy = y - item.h / 2;
      return {
        x: item.x + item.w / 2 + dx * Math.cos(angle) - dy * Math.sin(angle),
        y: item.y + item.h / 2 + dx * Math.sin(angle) + dy * Math.cos(angle),
      };
    };
    const before = [
      rendered(line, line.lineStartX, line.lineStartY),
      rendered(line, line.lineEndX, line.lineEndY),
    ];
    let current = line;
    for (let i = 0; i < 12; i++) current = { ...current, ...lineGeometryPatch(current, {}) };
    const after = [
      rendered(current, current.lineStartX, current.lineStartY),
      rendered(current, current.lineEndX, current.lineEndY),
    ];
    for (let i = 0; i < 2; i++) {
      expect(after[i].x).toBeCloseTo(before[i].x, 8);
      expect(after[i].y).toBeCloseTo(before[i].y, 8);
    }
  });
});
