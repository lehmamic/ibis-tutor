import type { LessonBlockView, LessonView } from '../../../shared/views/lessons.ts';
import type { LanguageTag } from '../../domain/languages/types.ts';
import { questionIndexes } from '../../domain/lessons/LessonBook.ts';
import { shuffled } from '../../domain/lessons/shuffle.ts';
import type {
  LessonBlock,
  LessonProps,
  LessonSource,
  PictureBlock,
  ReferenceBlock,
} from '../../domain/lessons/types.ts';
import { modelScene } from '../../domain/representations/modelScene.ts';
import type { LessonDeps } from './LessonDeps.ts';
import { type LessonPlace, lessonPlace } from './lessonPlace.ts';

export type ViewContext = {
  sourceTitle: (materialId: string) => string;
  definition: (term: string) => string;
  lessonTitle: (lessonId: string) => string | undefined;
  unreadablePicture: () => void;
};

const SOURCE_FALLBACK = 'Material';

const sourceText = (ctx: ViewContext, source: LessonSource) =>
  source.page ? `${ctx.sourceTitle(source.materialId)}, ${source.page}` : ctx.sourceTitle(source.materialId);

export function mainSourceText({ label, page }: LessonProps['mainSource']): string {
  return page && !label.includes(page) ? `${label}, ${page}` : label;
}

const langOf = ({ lang }: { lang?: LanguageTag }) => (lang ? { lang } : {});

// Why null and not an error: one picture that cannot be drawn must not keep the child out of the whole lesson.
function pictureView(block: PictureBlock, ctx: ViewContext): LessonBlockView | null {
  try {
    return {
      type: 'picture',
      scene: modelScene(block.template, block.values),
      caption: block.caption,
      source: sourceText(ctx, block.source),
    };
  } catch {
    ctx.unreadablePicture();
    return null;
  }
}

export function contentBlockView(block: ReferenceBlock, ctx: ViewContext): LessonBlockView | null {
  switch (block.type) {
    case 'text':
    case 'rule':
      return { type: block.type, text: block.text, ...langOf(block), source: sourceText(ctx, block.source) };
    case 'example':
      return {
        type: 'example',
        problem: block.problem,
        ...langOf(block),
        steps: block.steps,
        result: block.result,
        source: sourceText(ctx, block.source),
      };
    case 'picture':
      return pictureView(block, ctx);
    case 'glossary':
      return { type: 'glossary', term: block.term, definition: ctx.definition(block.term), text: block.text };
    case 'lesson': {
      const title = ctx.lessonTitle(block.lessonId);
      return title ? { type: 'lesson', lessonId: block.lessonId, title, text: block.text } : null;
    }
  }
}

function blockView(lesson: LessonProps, block: LessonBlock, index: number, ctx: ViewContext): LessonBlockView | null {
  if (block.type !== 'question') return contentBlockView(block, ctx);
  return {
    type: 'question',
    block: index,
    kind: block.kind,
    question: block.question,
    ...(block.answerLang ? { answerLang: block.answerLang } : {}),
    ...(block.choices ? { choices: shuffled(block.choices, `${lesson.id}/${index}`) } : {}),
    solved: lesson.progress.solved.includes(index),
    source: sourceText(ctx, block.source),
  };
}

// Why only up to the open question: the next part unlocks after a right answer, so nothing can be skipped.
export function lessonView(lesson: LessonProps, topic: string, ctx: ViewContext): LessonView {
  const open = questionIndexes(lesson).find((i) => !lesson.progress.solved.includes(i));
  const shown = open === undefined ? lesson.blocks.length : open + 1;
  return {
    id: lesson.id,
    subject: lesson.subject,
    topic,
    title: lesson.title,
    objective: lesson.objective,
    purpose: lesson.purpose,
    afterwards: lesson.afterwards,
    mainSource: mainSourceText(lesson.mainSource),
    blocks: lesson.blocks
      .slice(0, shown)
      .map((b, i) => blockView(lesson, b, i, ctx))
      .filter((b): b is LessonBlockView => b !== null),
    hidden: lesson.blocks.length - shown,
    questions: lesson.blocks.filter((b) => b.type === 'question').length,
    open: open ?? null,
    finished: !!lesson.progress.finished,
  };
}

export type LoadedContext = { ctx: ViewContext; place: LessonPlace; unreadable: () => number };

export async function loadViewContext(
  deps: LessonDeps,
  kidId: string,
  subject: string,
  topicId: string,
): Promise<LoadedContext> {
  const [place, glossary, book] = await Promise.all([
    lessonPlace(deps, kidId, topicId),
    deps.glossary.read(kidId),
    deps.lessons.read(kidId),
  ]);
  const terms = glossary.list(subject);
  let unreadable = 0;
  const ctx: ViewContext = {
    sourceTitle: (id) => place.sources.find((s) => s.materialId === id)?.title ?? SOURCE_FALLBACK,
    definition: (term) => terms.find((t) => t.term === term)?.definition ?? '',
    lessonTitle: (id) => book.list().find((l) => l.id === id && l.status === 'ready')?.title,
    unreadablePicture: () => unreadable++,
  };
  return { ctx, place, unreadable: () => unreadable };
}

export function logUnreadable(deps: LessonDeps, kidId: string, id: string, count: number): void {
  if (count) deps.logger.warn('storage', 'lesson.pictureUnreadable', { kid: kidId, correlationId: id, count });
}

export async function loadLessonView(deps: LessonDeps, kidId: string, lesson: LessonProps): Promise<LessonView> {
  const { ctx, place, unreadable } = await loadViewContext(deps, kidId, lesson.subject, lesson.topicId);
  const view = lessonView(lesson, place.topic.name, ctx);
  logUnreadable(deps, kidId, lesson.id, unreadable());
  return view;
}
