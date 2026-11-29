/** Bounds shared by component editing and portable project validation. */
export function validComponentNumber(field: string, value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (field === 'opacity') return value >= 0 && value <= 1;
  if (field === 'fontSize') return value > 0 && value <= 8192;
  if (field === 'strokeWidth') return value >= 0 && value <= 8192;
  return false;
}
