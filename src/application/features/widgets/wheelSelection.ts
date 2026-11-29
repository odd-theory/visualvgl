import { clamp } from '../../common/numbers';

export function wheelIndexFromValue(value: unknown, itemCount: number): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || !Number.isInteger(itemCount) || itemCount <= 0) return 0;
  return clamp(Math.round(numeric), 0, itemCount - 1);
}

/** Snap a vertical drag to a bounded item index, with symmetric half-step rounding. */
export function wheelIndexFromDrag(
  startIndex: number,
  deltaY: number,
  spacing: number,
  itemCount: number,
): number {
  if (
    !Number.isFinite(startIndex) ||
    !Number.isFinite(deltaY) ||
    !Number.isFinite(spacing) ||
    spacing <= 0 ||
    !Number.isInteger(itemCount) ||
    itemCount <= 0
  )
    return 0;
  const distance = deltaY / spacing;
  const steps = Math.sign(distance) * Math.floor(Math.abs(distance) + 0.5);
  return clamp(startIndex - steps, 0, itemCount - 1);
}
