import { labelText } from '../practice/mathLabels.ts';
import type { MaterialResult, SheetMistake } from './types.ts';

export const MAX_RESULT_BLOCKS = 10;

type BlockSource = Partial<Pick<MaterialResult, 'mistakes' | 'stumblingBlocks'>>;

// Why unknown entries: a damaged job file must read as empty, not break every list of the child.
const entries = (list: unknown): unknown[] => (Array.isArray(list) ? list : []);
const isMistake = (x: unknown): x is SheetMistake => !!x && typeof x === 'object';
const isText = (x: unknown): x is string => typeof x === 'string';

export function resultBlocks(result: BlockSource | null | undefined): string[] {
  const labels = entries(result?.mistakes)
    .filter(isMistake)
    .flatMap((m) => labelText(m.label) ?? []);
  const blocks = entries(result?.stumblingBlocks).filter(isText);
  return [...new Set([...labels, ...blocks])].slice(0, MAX_RESULT_BLOCKS);
}
