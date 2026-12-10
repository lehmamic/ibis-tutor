// ids.ts – Ids like "g-mi8x2k-3": time in base 36 plus a counter, so two ids in the same millisecond differ.
let lastTime = 0,
  counter = 0;
export function newId(prefix: string): string {
  const now = Date.now();
  counter = now === lastTime ? counter + 1 : 0;
  lastTime = now;
  return `${prefix}-${now.toString(36)}-${counter.toString(36)}`;
}
