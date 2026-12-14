import { labelText } from '../practice/mathLabels.ts';
import type { MaterialResult } from './types.ts';

export const MAX_RESULT_BLOCKS = 10;

type BlockSource = Partial<Pick<MaterialResult, 'mistakes' | 'stumblingBlocks'>>;

export function resultBlocks({ mistakes = [], stumblingBlocks = [] }: BlockSource = {}): string[] {
  const labels = mistakes.flatMap((m) => labelText(m.label) ?? []);
  return [...new Set([...labels, ...stumblingBlocks])].slice(0, MAX_RESULT_BLOCKS);
}
