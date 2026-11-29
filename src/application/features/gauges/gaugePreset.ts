import type { Element } from '../../project/schema';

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
  minorTicks?: number;
  unit?: string;
  warningZone?: { start: number; end: number; color: string };
  needle?: { variable: string; color: string; useWarningZone?: boolean };
};

/** Create an editable scale from ordinary line and text layers, not a special widget. */
export function createGaugeScale(
  options: GaugeScaleOptions,
  makeId: () => string,
  parentId?: string,
): Element[] {
  const {
    x,
    y,
    size,
    min,
    max,
    divisions,
    startAngle,
    endAngle,
    tickColor,
    labelColor,
    minorTicks = 0,
    unit = '',
    warningZone,
    needle,
  } = options;
  if (
    ![x, y, size, min, max, divisions, startAngle, endAngle].every(Number.isFinite) ||
    size < 48 ||
    !Number.isInteger(divisions) ||
    divisions < 1 ||
    divisions > 100 ||
    !Number.isInteger(minorTicks) ||
    minorTicks < 0 ||
    minorTicks > 9 ||
    unit.length > 32 ||
    max <= min ||
    endAngle <= startAngle ||
    endAngle - startAngle > 360
  )
    throw new Error(
      'Use a positive size, an increasing range and angles, 1–100 major divisions, and 0–9 minor ticks.',
    );
  if (
    warningZone &&
    (!Number.isFinite(warningZone.start) ||
      !Number.isFinite(warningZone.end) ||
      warningZone.start < min ||
      warningZone.end > max ||
      warningZone.start >= warningZone.end)
  )
    throw new Error('Warning zone must be an increasing range within the scale.');
  if (needle && !needle.variable.trim())
    throw new Error('Choose a numeric variable for the needle.');
  if (needle?.useWarningZone && !warningZone)
    throw new Error('Add a warning zone before using its color for the needle.');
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
  if (warningZone) {
    const toAngle = (value: number) =>
      (((startAngle + ((endAngle - startAngle) * (value - min)) / (max - min)) % 360) + 360) % 360;
    layers.push({
      ...common,
      id: makeId(),
      name: 'Warning zone',
      type: 'arc',
      parentId: rootId,
      x,
      y,
      w: size,
      h: size,
      fill: warningZone.color,
      stroke: warningZone.color,
      arcStartAngle: toAngle(warningZone.start),
      arcEndAngle: toAngle(warningZone.end),
      arcRangeMin: 0,
      arcRangeMax: 100,
      arcLineWidth: Math.max(2, size * 0.025),
      arcCap: 'butt',
    });
  }

  const addTick = (fraction: number, major: boolean, index: number) => {
    const angle = ((startAngle + (endAngle - startAngle) * fraction) * Math.PI) / 180,
      cos = Math.cos(angle),
      sin = Math.sin(angle),
      tickInner = major ? inner : size * 0.435,
      ax = x + center + tickInner * cos,
      ay = y + center + tickInner * sin,
      bx = x + center + outer * cos,
      by = y + center + outer * sin,
      left = Math.min(ax, bx),
      top = Math.min(ay, by);
    layers.push({
      ...common,
      id: makeId(),
      name: `${major ? 'Tick' : 'Minor tick'} ${index + 1}`,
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
      strokeWidth: major ? 2 : 1,
    });
  };
  for (let index = 0; index <= divisions; index++) {
    const fraction = index / divisions,
      angle = ((startAngle + (endAngle - startAngle) * fraction) * Math.PI) / 180,
      cos = Math.cos(angle),
      sin = Math.sin(angle);
    addTick(fraction, true, index);
    if (index < divisions)
      for (let minor = 1; minor <= minorTicks; minor++)
        addTick(
          (index + minor / (minorTicks + 1)) / divisions,
          false,
          index * minorTicks + minor - 1,
        );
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
  if (unit)
    layers.push({
      ...common,
      id: makeId(),
      name: 'Unit',
      type: 'text',
      parentId: rootId,
      x: x + center - size * 0.2,
      y: y + center + size * 0.14,
      w: size * 0.4,
      h: 24,
      fill: labelColor,
      text: unit,
    });
  if (needle) {
    const length = size * 0.34;
    layers.push({
      ...common,
      id: makeId(),
      name: 'Needle',
      type: 'line',
      parentId: rootId,
      x: x + center,
      y: y + center,
      w: length,
      h: 1,
      lineStartX: 0,
      lineStartY: 0,
      lineEndX: length,
      lineEndY: 0,
      lineCap: 'round',
      stroke: needle.color,
      strokeWidth: Math.max(2, size * 0.015),
      variable: needle.variable,
      bindingMap: {
        inputMin: min,
        inputMax: max,
        outputMin: startAngle,
        outputMax: endAngle,
        clamp: true,
      },
      valueThreshold:
        needle.useWarningZone && warningZone
          ? { at: warningZone.start, color: warningZone.color }
          : undefined,
    });
  }
  return layers;
}
