import type { Element } from './schema';

export type ComponentField =
  | 'text'
  | 'fill'
  | 'stroke'
  | 'opacity'
  | 'visible'
  | 'fontSize'
  | 'strokeWidth'
  | 'arcStartAngle'
  | 'arcEndAngle'
  | 'arcLineWidth';

export function componentFieldValue(
  element: Element,
  field: ComponentField,
): string | number | boolean {
  if (field === 'arcStartAngle') return element.arcStartAngle ?? 135;
  if (field === 'arcEndAngle') return element.arcEndAngle ?? 45;
  if (field === 'arcLineWidth') return element.arcLineWidth ?? 12;
  return element[field];
}

/** Bounds shared by component editing and portable project validation. */
export function validComponentNumber(field: string, value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (field === 'opacity') return value >= 0 && value <= 1;
  if (field === 'fontSize') return value > 0 && value <= 8192;
  if (field === 'strokeWidth') return value >= 0 && value <= 8192;
  if (field === 'arcStartAngle' || field === 'arcEndAngle') return value >= 0 && value <= 360;
  if (field === 'arcLineWidth') return value > 0 && value <= 8192;
  return false;
}
