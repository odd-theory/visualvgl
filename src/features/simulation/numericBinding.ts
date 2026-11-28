import type { Element } from '../../domain/document/model';
export function mapNumeric(value: number, map: Element['bindingMap']): number {
  if (!map || map.inputMax === map.inputMin) return value;
  let t = (value - map.inputMin) / (map.inputMax - map.inputMin);
  if (map.clamp) t = Math.max(0, Math.min(1, t));
  return map.outputMin + t * (map.outputMax - map.outputMin);
}
export function formatNumeric(value: number, format: Element['numberFormat']): string {
  return format
    ? `${format.prefix}${value.toFixed(format.decimals)}${format.suffix}`
    : String(value);
}
