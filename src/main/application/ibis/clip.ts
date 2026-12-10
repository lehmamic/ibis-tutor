export const clip = (value: unknown, length: number): string =>
  String(value ?? '')
    .trim()
    .slice(0, length);
