import { KidError } from '../KidError.ts';
import { cleanBlock, cleanMainSource, type LessonContext, lessonText } from './cleanLesson.ts';
import type { MissingBlock, ReferenceBlock, ReferenceDraft } from './types.ts';

export const REFERENCE_LIMITS = {
  title: 80,
  text: 300,
  short: 200,
  maxBlocks: 10,
  budget: 2400,
  picture: 400,
  missing: 5,
} as const;

export const NO_REFERENCE_TITLE = 'Der Spickzettel hat keinen Titel.';
export const NO_REFERENCE_SOURCE = 'Der Spickzettel nennt keine Hauptquelle aus dem freigegebenen Material.';
export const NO_RULE = 'Der Spickzettel hat keinen Merksatz.';

type Raw = Record<string, unknown>;

const record = (x: unknown): Raw => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Raw) : {});

// Why a size per block: the sheet must fit one A4 page, so long texts and many pictures count against one budget.
export function blockSize(block: ReferenceBlock): number {
  switch (block.type) {
    case 'text':
    case 'rule':
      return block.text.length;
    case 'example':
      return block.problem.length + block.result.length + block.steps.join('').length;
    case 'picture':
      return REFERENCE_LIMITS.picture + block.caption.length;
    case 'glossary':
      return block.term.length + block.text.length;
    case 'lesson':
      return block.text.length;
  }
}

const fitsSheet = (block: ReferenceBlock): boolean =>
  (block.type !== 'text' && block.type !== 'rule') || block.text.length <= REFERENCE_LIMITS.text;

function withinBudget(blocks: readonly ReferenceBlock[]): ReferenceBlock[] {
  const kept: ReferenceBlock[] = [];
  let used = 0;
  for (const block of blocks) {
    const size = blockSize(block);
    if (kept.length === REFERENCE_LIMITS.maxBlocks || used + size > REFERENCE_LIMITS.budget) continue;
    kept.push(block);
    used += size;
  }
  return kept;
}

function cleanMissing(x: unknown): MissingBlock[] {
  return (Array.isArray(x) ? x : [])
    .map((m) => ({ block: lessonText(record(m).block, 60), why: lessonText(record(m).why, REFERENCE_LIMITS.short) }))
    .filter((m) => m.block && m.why)
    .slice(0, REFERENCE_LIMITS.missing);
}

// Why no questions: a reference sheet is for looking things up, and only a lesson unlocks parts after an answer.
// Why throw and not shorten: a sheet without its title, source or rule would be a page without the main point.
export function cleanReference(answer: unknown, ctx: LessonContext): ReferenceDraft {
  const raw = record(answer);
  const title = lessonText(raw.title, REFERENCE_LIMITS.title);
  if (!title) throw new KidError(NO_REFERENCE_TITLE);
  const mainSource = cleanMainSource(raw.mainSource, ctx);
  if (!mainSource) throw new KidError(NO_REFERENCE_SOURCE);
  const given = (Array.isArray(raw.blocks) ? raw.blocks : []).slice(0, REFERENCE_LIMITS.maxBlocks * 2);
  const blocks = withinBudget(
    given
      .map((b) => cleanBlock(b, ctx))
      .filter((b): b is ReferenceBlock => b !== null && b.type !== 'question' && fitsSheet(b)),
  );
  if (!blocks.some((b) => b.type === 'rule')) throw new KidError(NO_RULE);
  return { title, mainSource, blocks, missing: cleanMissing(raw.missing), dropped: given.length - blocks.length };
}
