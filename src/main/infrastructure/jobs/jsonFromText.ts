// Why: an agent sometimes writes a sentence before the JSON object.
export function jsonFromText(text: string): Record<string, unknown> | null {
  const a = text.indexOf('{'),
    b = text.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  try {
    return JSON.parse(text.slice(a, b + 1));
  } catch {
    return null;
  }
}
