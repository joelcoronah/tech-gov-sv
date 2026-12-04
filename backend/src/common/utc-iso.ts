export function toUtcIso(value: Date): string {
  if (Number.isNaN(value.getTime())) {
    throw new RangeError('Invalid date');
  }
  return value.toISOString().replace(/\.\d{3}Z$/, 'Z');
}
