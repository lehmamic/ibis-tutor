export const LINE_LENGTH = 160;
export const MAX_LINES = 5;

export const cleanText = (value: unknown, length: number): string =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, length);

export const cleanLines = (value: unknown, max = MAX_LINES, length = LINE_LENGTH): string[] =>
  (Array.isArray(value) ? value : [])
    .map((line) => cleanText(line, length))
    .filter(Boolean)
    .slice(0, max);

export const sameWords = (a: string, b: string): boolean =>
  a.trim().localeCompare(b.trim(), 'de', { sensitivity: 'accent' }) === 0;
