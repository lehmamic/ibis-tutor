import type { DiffPart, TextDiff } from './types.ts';

function commonTable(a: string[], b: string[]): number[][] {
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  return table;
}

function addPart(parts: DiffPart[], text: string, mark: boolean): void {
  const last = parts.at(-1);
  if (last && !!last.mark === mark) last.text += text;
  else parts.push(mark ? { text, mark: true } : { text });
}

export function textDiff(given: string, expected: string): TextDiff {
  const a = [...given],
    b = [...expected];
  const table = commonTable(a, b);
  const out: TextDiff = { given: [], expected: [] };
  let i = 0,
    j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      addPart(out.given, a[i++], false);
      addPart(out.expected, b[j++], false);
    } else if (j >= b.length || (i < a.length && table[i + 1][j] >= table[i][j + 1])) addPart(out.given, a[i++], true);
    else addPart(out.expected, b[j++], true);
  }
  return out;
}
