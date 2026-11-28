import { clamp } from '../../common/numbers';
import type { Element } from '../../project/schema';
export function mapNumeric(value: number, map: Element['bindingMap']): number {
  if (!map || map.inputMax === map.inputMin) return value;
  let t = (value - map.inputMin) / (map.inputMax - map.inputMin);
  if (map.clamp) t = clamp(t, 0, 1);
  return map.outputMin + t * (map.outputMax - map.outputMin);
}
export function formatNumeric(value: number, format: Element['numberFormat']): string {
  return format
    ? `${format.prefix}${value.toFixed(format.decimals)}${format.suffix}`
    : String(value);
}
