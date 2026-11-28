import type { Element } from '../../domain/document/model';

export type GaugeScaleOptions = {
  x: number;
  y: number;
  size: number;
  min: number;
  max: number;
  divisions: number;
  startAngle: number;
  endAngle: number;
  tickColor: string;
  labelColor: string;
};

/** Create an editable scale from ordinary line and text layers, not a special widget. */
export function createGaugeScale(
  options: GaugeScaleOptions,
  makeId: () => string,
  parentId?: string,
): Element[] {
  const { x, y, size, min, max, divisions, startAngle, endAngle, tickColor, labelColor } = options;
  if (
    ![x, y, size, min, max, divisions, startAngle, endAngle].every(Number.isFinite) ||
    size < 48 ||
    !Number.isInteger(divisions) ||
    divisions < 1 ||
    divisions > 100 ||
    max <= min ||
    endAngle <= startAngle ||
    endAngle - startAngle > 360
  )
    throw new Error('Invalid gauge scale geometry or range.');
  const rootId = makeId(),
    center = size / 2,
    outer = size * 0.47,
    inner = size * 0.4,
    labelRadius = size * 0.31;
  const common = {
    rotation: 0,
    locked: false,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    visible: true,
    strokeWidth: 2,
    fill: '#00000000',
    stroke: '#00000000',
    text: '',
    fontSize: 16,
    radius: 0,
  };
  const root: Element = {
    ...common,
    id: rootId,
    name: 'Gauge scale',
    type: 'group',
    parentId,
    x,
    y,
    w: size,
    h: size,
  };
  const layers: Element[] = [root];
  for (let index = 0; index <= divisions; index++) {
    const fraction = index / divisions,
      angle = ((startAngle + (endAngle - startAngle) * fraction) * Math.PI) / 180,
      cos = Math.cos(angle),
      sin = Math.sin(angle),
      ax = x + center + inner * cos,
      ay = y + center + inner * sin,
      bx = x + center + outer * cos,
      by = y + center + outer * sin,
      left = Math.min(ax, bx),
      top = Math.min(ay, by);
    layers.push({
      ...common,
      id: makeId(),
      name: `Tick ${index + 1}`,
      type: 'line',
      parentId: rootId,
      x: left,
      y: top,
      w: Math.max(1, Math.abs(bx - ax)),
      h: Math.max(1, Math.abs(by - ay)),
      lineStartX: ax - left,
      lineStartY: ay - top,
      lineEndX: bx - left,
      lineEndY: by - top,
      lineCap: 'round',
      stroke: tickColor,
    });
    const value = min + (max - min) * fraction,
      label = String(Number(value.toPrecision(6)));
    layers.push({
      ...common,
      id: makeId(),
      name: `Label ${label}`,
      type: 'text',
      parentId: rootId,
      x: x + center + labelRadius * cos - 20,
      y: y + center + labelRadius * sin - 10,
      w: 40,
      h: 20,
      fill: labelColor,
      text: label,
    });
  }
  return layers;
}
