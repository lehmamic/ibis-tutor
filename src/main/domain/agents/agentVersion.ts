const VERSION = /(\d+)\.(\d+)\.(\d+)/;

const partsOf = (version: string): number[] | null => VERSION.exec(version)?.slice(1).map(Number) ?? null;

// Why false for an unreadable version: a changed output format must not lock out an agent that works.
export function isOlderThan(version: string | undefined, minimum: string): boolean {
  const have = partsOf(version ?? '');
  const need = partsOf(minimum);
  if (!have || !need) return false;
  const different = have.findIndex((part, index) => part !== need[index]);
  return different >= 0 && have[different] < need[different];
}
