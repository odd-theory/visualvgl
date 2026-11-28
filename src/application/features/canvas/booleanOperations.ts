import polygonClipping, { type Pair, type Polygon } from 'polygon-clipping';
const { difference, intersection, union, xor } = polygonClipping;
import type { Element, Project } from '../../project/schema';
import { triangulatePolygon } from '../../common/geometry/triangulate';
import { resolveComponentElement } from '../components/componentLibrary';

export type BooleanOperation = 'union' | 'subtract' | 'intersect' | 'xor';

/** Apply a boolean operation to simple filled vector layers on the same parent. */
export function applyBooleanOperation(
  project: Project,
  screenId: string,
  selectedIds: string[],
  operation: BooleanOperation,
  makeId: () => string,
) {
  const screen = project.screens.find((item) => item.id === screenId);
  if (!screen) throw new Error('The current page does not exist.');
  const selected = new Set(selectedIds);
  const operands = screen.elements.filter((item) => selected.has(item.id));
  if (operands.length < 2 || operands.length !== selected.size)
    throw new Error('Select at least two vector layers.');
  if (operands.some((item) => item.parentId !== operands[0].parentId))
    throw new Error('Select layers with the same parent.');
  const byId = new Map(screen.elements.map((item) => [item.id, item]));
  for (const item of operands) {
    let ancestor: Element | undefined = item;
    while (ancestor) {
      if (ancestor.locked || !ancestor.visible)
        throw new Error('Unlock and show the selected layers first.');
      ancestor = ancestor.parentId ? byId.get(ancestor.parentId) : undefined;
    }
    if (!['rect', 'polygon'].includes(item.type) || (item.type === 'rect' && item.radius !== 0))
      throw new Error('Boolean operations currently support sharp rectangles and polygons.');
    if (
      item.componentId ||
      item.componentInstanceId ||
      item.componentSourceId ||
      item.designOnly ||
      item.interactions?.length ||
      item.variable ||
      item.action ||
      item.fillGradient
    )
      throw new Error(
        'Detach components and remove interactions, bindings and gradients before applying a boolean operation.',
      );
    if (item.fill === '#00000000' && !item.fillVariable)
      throw new Error('Boolean operations require filled shapes.');
  }
  for (const item of screen.elements) {
    if (selected.has(item.id)) continue;
    if (
      resolveComponentElement(project, item).interactions?.some((flow) =>
        flow.actions.some(
          (action) => action.type === 'setVisibility' && selected.has(action.elementId),
        ),
      )
    )
      throw new Error(
        'A selected layer is referenced by an interaction. Remove the reference before applying a boolean operation.',
      );
  }
  const polygon = (item: Element): Polygon => {
    const points =
      item.type === 'rect'
        ? [
            { x: 0, y: 0 },
            { x: item.w, y: 0 },
            { x: item.w, y: item.h },
            { x: 0, y: item.h },
          ]
        : item.polygonPoints || [];
    if (!triangulatePolygon(points))
      throw new Error(
        'Each operand must be a simple, non-degenerate shape with at most 512 points.',
      );
    const radians = (item.rotation * Math.PI) / 180,
      cosine = Math.cos(radians),
      sine = Math.sin(radians);
    const ring: Pair[] = points.map((point) => {
      const dx = point.x - item.w / 2,
        dy = point.y - item.h / 2;
      return [
        item.x + item.w / 2 + dx * cosine - dy * sine,
        item.y + item.h / 2 + dx * sine + dy * cosine,
      ];
    });
    ring.push([...ring[0]]);
    return [ring];
  };
  const shapes = operands.map(polygon),
    [first, ...rest] = shapes;
  const result =
    operation === 'union'
      ? union(first, ...rest)
      : operation === 'subtract'
        ? difference(first, ...rest)
        : operation === 'intersect'
          ? intersection(first, ...rest)
          : xor(first, ...rest);
  if (result.some((shape) => shape.length !== 1)) {
    const style = operands[0];
    const pieces = result
      .flatMap((shape) => {
        const outer = shape[0];
        const holes = shape.slice(1);
        if (holes.length > 32) throw new Error('The result has too many holes to decompose.');
        if (!holes.length) return [outer.slice(0, -1)];
        const xs = outer.map((point) => point[0]),
          ys = outer.map((point) => point[1]),
          minX = Math.min(...xs),
          maxX = Math.max(...xs),
          minY = Math.min(...ys),
          maxY = Math.max(...ys),
          margin = Math.max(1, maxX - minX, maxY - minY),
          cuts = [
            ...new Set(
              holes.map((hole) => {
                const values = hole.map((point) => point[0]);
                return (Math.min(...values) + Math.max(...values)) / 2;
              }),
            ),
          ].sort((a, b) => a - b),
          bounds = [minX - margin, ...cuts, maxX + margin];
        return bounds.slice(0, -1).flatMap((left, index) => {
          const right = bounds[index + 1];
          const clip: Polygon = [
            [
              [left, minY - margin],
              [right, minY - margin],
              [right, maxY + margin],
              [left, maxY + margin],
              [left, minY - margin],
            ],
          ];
          return intersection(shape, clip).map((part) => {
            if (part.length !== 1)
              throw new Error('The result could not be decomposed into simple polygons.');
            return part[0].slice(0, -1);
          });
        });
      })
      .filter((ring) => ring.length >= 3);
    if (
      pieces.length > 128 ||
      pieces.some((ring) => !triangulatePolygon(ring.map(([x, y]) => ({ x, y }))))
    )
      throw new Error('The result is too complex to decompose into exportable polygons.');
    const all = result.flatMap((shape) => shape[0]),
      minX = Math.min(...all.map((point) => point[0])),
      minY = Math.min(...all.map((point) => point[1])),
      maxX = Math.max(...all.map((point) => point[0])),
      maxY = Math.max(...all.map((point) => point[1])),
      rootId = makeId();
    const root: Element = {
      ...style,
      id: rootId,
      name: `${operation} result`,
      type: 'group',
      x: minX,
      y: minY,
      w: Math.max(1, maxX - minX),
      h: Math.max(1, maxY - minY),
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      fill: '#00000000',
      stroke: '#00000000',
      fillVariable: undefined,
      interactions: undefined,
      componentId: undefined,
      overrides: undefined,
    };
    const layer = (ring: Pair[], index: number, outline: boolean): Element => {
      const x = Math.min(...ring.map((point) => point[0])),
        y = Math.min(...ring.map((point) => point[1]));
      const right = Math.max(...ring.map((point) => point[0])),
        bottom = Math.max(...ring.map((point) => point[1]));
      return {
        ...style,
        id: makeId(),
        name: `${outline ? 'Outline' : 'Fill'} ${index + 1}`,
        type: 'polygon',
        parentId: rootId,
        x,
        y,
        w: Math.max(1, right - x),
        h: Math.max(1, bottom - y),
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        radius: 0,
        fill: outline ? '#00000000' : style.fill,
        fillVariable: outline ? undefined : style.fillVariable,
        stroke: outline ? style.stroke : '#00000000',
        polygonPoints: ring.map(([px, py]) => ({ x: px - x, y: py - y })),
        interactions: undefined,
        componentId: undefined,
        overrides: undefined,
      };
    };
    const fills = pieces.map((ring, index) => layer(ring, index, false));
    const outlines =
      style.stroke === '#00000000'
        ? []
        : result
            .flatMap((shape) => shape.map((ring) => ring.slice(0, -1)))
            .map((ring, index) => layer(ring, index, true));
    if (outlines.some((item) => !triangulatePolygon(item.polygonPoints || [])))
      throw new Error('The result contains an outline too complex to export.');
    const position = screen.elements.findIndex((item) => selected.has(item.id));
    const remaining = screen.elements.filter((item) => !selected.has(item.id));
    remaining.splice(position, 0, root, ...fills, ...outlines);
    return { elements: remaining, selectedIds: [rootId] };
  }
  const rings = result.map((shape) => shape[0].slice(0, -1)).filter((ring) => ring.length >= 3);
  if (rings.some((ring) => ring.length > 512))
    throw new Error('The result is too complex for the current LVGL polygon exporter.');
  const style = operands[0],
    parentId = style.parentId;
  const generated: Element[] = rings.map((ring, index) => {
    const x = Math.min(...ring.map((point) => point[0])),
      y = Math.min(...ring.map((point) => point[1]));
    const right = Math.max(...ring.map((point) => point[0])),
      bottom = Math.max(...ring.map((point) => point[1]));
    return {
      ...style,
      id: makeId(),
      name: `${operation} ${index + 1}`,
      type: 'polygon',
      parentId,
      x,
      y,
      w: Math.max(1, right - x),
      h: Math.max(1, bottom - y),
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      radius: 0,
      polygonPoints: ring.map(([px, py]) => ({ x: px - x, y: py - y })),
      interactions: undefined,
      componentId: undefined,
      overrides: undefined,
    };
  });
  const position = screen.elements.findIndex((item) => selected.has(item.id));
  const remaining = screen.elements.filter((item) => !selected.has(item.id));
  // The first selected operand supplies the visual style and the result occupies its stack position.
  remaining.splice(position, 0, ...generated);
  return { elements: remaining, selectedIds: generated.map((item) => item.id) };
}
