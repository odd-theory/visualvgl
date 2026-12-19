import type { Element } from '../../project/schema';
import { clamp } from '../../common/numbers';

/** Map a document-space pointer to the slider's rotated local track. */
export function sliderValueAtPoint(
  element: Element,
  point: { x: number; y: number },
  min: number,
  max: number,
  integer: boolean,
): number {
  const angle = (-element.rotation * Math.PI) / 180;
  const cx = element.w / 2,
    cy = element.h / 2;
  const dx = point.x - element.x - cx,
    dy = point.y - element.y - cy;
  const localX = dx * Math.cos(angle) - dy * Math.sin(angle) + cx;
  const value = min + clamp(localX / Math.max(1, element.w), 0, 1) * (max - min);
  return integer ? Math.round(value) : value;
}
