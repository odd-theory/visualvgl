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
  | 'arcLineWidth'
  | 'pressedFill'
  | 'onFill'
  | 'knobFill'
  | 'activeKnobFill'
  | 'carouselItemSpacing'
  | 'carouselScaleFalloff'
  | 'carouselOpacityFalloff'
  | 'carouselSelectedColor'
  | 'carouselTextColor';

export function componentFieldValue(
  element: Element,
  field: ComponentField,
): string | number | boolean {
  if (field === 'arcStartAngle') return element.arcStartAngle ?? 135;
  if (field === 'arcEndAngle') return element.arcEndAngle ?? 45;
  if (field === 'arcLineWidth') return element.arcLineWidth ?? 12;
  if (field === 'pressedFill') return element.pressedFill || '#95ca4c';
  if (field === 'onFill') return element.onFill || '#b5ec64';
  if (field === 'knobFill') return element.knobFill || '#dbe0e1';
  if (field === 'activeKnobFill') return element.activeKnobFill || '#253314';
  if (field === 'carouselItemSpacing') return element.carouselItemSpacing ?? 38;
  if (field === 'carouselScaleFalloff') return element.carouselScaleFalloff ?? 0.16;
  if (field === 'carouselOpacityFalloff') return element.carouselOpacityFalloff ?? 0.28;
  if (field === 'carouselSelectedColor') return element.carouselSelectedColor ?? '#b5ec64';
  if (field === 'carouselTextColor') return element.carouselTextColor ?? '#e8ece7';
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
  if (field === 'carouselItemSpacing') return value > 0 && value <= 32767;
  if (field === 'carouselScaleFalloff' || field === 'carouselOpacityFalloff')
    return value >= 0 && value <= 1;
  return false;
}
