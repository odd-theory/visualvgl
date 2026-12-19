import type { Element } from '../../project/schema';

/** Thresholds compare raw input values before any display mapping. */
export function thresholdColor(
  value: unknown,
  threshold: Element['valueThreshold'],
  fallback: string,
): string {
  return threshold && typeof value === 'number' && Number.isFinite(value) && value >= threshold.at
    ? threshold.color
    : fallback;
}
