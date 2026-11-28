import { clamp } from '../../common/numbers';
import type { Variable } from '../../project/schema';
export type RuntimeValueResult =
  { ok: true; value: Variable['value'] } | { ok: false; message: string };
/** Clamp numeric values to declared bounds; reject values that cannot be represented. */
export function normalizeRuntimeValue(
  variable: Variable,
  value: Variable['value'],
): RuntimeValueResult {
  if (variable.type === 'integer' || variable.type === 'float') {
    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      (variable.type === 'integer' &&
        (!Number.isInteger(value) || value < -2147483648 || value > 2147483647))
    )
      return { ok: false, message: `${variable.name} requires a valid ${variable.type} value.` };
    if (
      (variable.min !== undefined && !Number.isFinite(variable.min)) ||
      (variable.max !== undefined && !Number.isFinite(variable.max)) ||
      (variable.min !== undefined && variable.max !== undefined && variable.min > variable.max) ||
      (variable.type === 'integer' &&
        [variable.min, variable.max].some(
          (bound) =>
            bound !== undefined &&
            (!Number.isInteger(bound) || bound < -2147483648 || bound > 2147483647),
        ))
    )
      return { ok: false, message: `${variable.name} has an invalid range.` };
    return {
      ok: true,
      value: clamp(value, variable.min ?? -Infinity, variable.max ?? Infinity),
    };
  }
  if (variable.type === 'boolean')
    return typeof value === 'boolean'
      ? { ok: true, value }
      : { ok: false, message: `${variable.name} requires a boolean value.` };
  if (
    typeof value !== 'string' ||
    value.includes('\0') ||
    new TextEncoder().encode(value).length > 255
  )
    return {
      ok: false,
      message: `${variable.name} requires text of at most 255 UTF-8 bytes with no null characters.`,
    };
  if (variable.type === 'enum' && !variable.options?.includes(value))
    return { ok: false, message: `${variable.name} requires a declared enum option.` };
  return { ok: true, value };
}
