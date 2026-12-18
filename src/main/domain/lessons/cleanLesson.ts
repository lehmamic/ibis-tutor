import { cleanCheck } from '../content/mathContent.ts';
import { cleanTask } from '../content/variant.ts';
import { KidError } from '../KidError.ts';
import { isForeign, languageTag } from '../languages/languageTag.ts';
import type { LanguageTag } from '../languages/types.ts';
import type { AskedQuestion } from '../material/homework.ts';
import { checkNumber, simplify } from '../practice/checkAnswer.ts';
import { modelScene } from '../representations/modelScene.ts';
import { cleanTemplate } from '../representations/template.ts';
import type { ParamValues } from '../representations/types.ts';
import type {
  ExampleBlock,
  LessonBlock,
  LessonDraft,
  LessonSource,
  MainSource,
  MissingBlock,
  PictureBlock,
  QuestionBlock,
  QuestionKind,
} from './types.ts';

export type LessonContext = {
  math: boolean;
  sources: readonly { materialId: string; label: string }[];
  glossary: readonly string[];
  lessons: readonly string[];
  isHomework?: (question: AskedQuestion) => boolean;
};

export const LESSON_LIMITS = {
  title: 80,
  objective: 160,
  purpose: 200,
  afterwards: 160,
  text: 600,
  short: 200,
  step: 200,
  steps: 6,
  page: 40,
  minBlocks: 3,
  maxBlocks: 12,
  missing: 5,
} as const;

const CHOICE_FACTOR = 2;
const CHOICE_SLACK = 3;
export const QUESTION_KINDS: readonly QuestionKind[] = ['choice', 'number', 'word'];
const MARKUP = /<\/?[a-z!][^>]*>|\]\(|```/i;

export const NO_MAIN_SOURCE = 'Die Lektion nennt keine Hauptquelle aus dem freigegebenen Material.';
export const NO_QUESTION = 'Die Lektion hat keine Frage, die die App prüfen kann.';
export const TOO_SHORT = 'Die Lektion ist zu kurz geraten.';
export const NO_FRAME = 'Der Lektion fehlen Titel, Lernziel, Zweck oder «Danach kannst du …».';
export const MATH_ORDER =
  'Die Mathe-Lektion zeigt vor der ersten Frage kein Beispiel oder endet nicht mit einer Frage.';

type Raw = Record<string, unknown>;

const record = (x: unknown): Raw => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Raw) : {});

export function lessonText(x: unknown, max: number): string {
  if (typeof x !== 'string' && typeof x !== 'number') return '';
  const text = String(x).replace(/\s+/g, ' ').trim();
  return MARKUP.test(text) ? '' : text.slice(0, max);
}

// Why only foreign ones: the speaker button stands at what the child learns to hear, not at every German sentence.
const langOf = (raw: Raw): { lang?: LanguageTag } => {
  const lang = languageTag(raw.lang);
  return lang && isForeign(lang) ? { lang } : {};
};

function cleanSource(x: unknown, ctx: LessonContext): LessonSource | null {
  const raw = record(x);
  const materialId = typeof raw.materialId === 'string' ? raw.materialId : '';
  if (!ctx.sources.some((s) => s.materialId === materialId)) return null;
  const page = lessonText(raw.page, LESSON_LIMITS.page);
  return { materialId, ...(page ? { page } : {}) };
}

export function cleanMainSource(x: unknown, ctx: LessonContext): MainSource | null {
  const source = cleanSource(x, ctx);
  if (!source) return null;
  const known = ctx.sources.find((s) => s.materialId === source.materialId)!;
  const label = lessonText(record(x).label, LESSON_LIMITS.short) || known.label;
  return { ...source, label };
}

// Why: similar lengths keep the longest answer from giving the solution away.
export function choicesBalanced(choices: readonly string[]): boolean {
  const lengths = choices.map((c) => c.length);
  const longest = Math.max(...lengths);
  const shortest = Math.min(...lengths);
  return longest <= shortest * CHOICE_FACTOR || longest - shortest <= CHOICE_SLACK;
}

const repeatsAny = (ctx: LessonContext, texts: readonly string[]): boolean =>
  texts.some((text) => !!ctx.isHomework?.(text));

function cleanQuestion(raw: Raw, source: LessonSource, ctx: LessonContext): QuestionBlock | null {
  if (!QUESTION_KINDS.includes(raw.kind as QuestionKind)) return null;
  const task = cleanTask({ ...raw, representation: undefined });
  if (!task || task.kind === 'representation' || !task.question.length) return null;
  if (task.question.some((p) => MARKUP.test(typeof p === 'string' ? p : p.big))) return null;
  if (ctx.isHomework?.(task.question) || repeatsAny(ctx, [task.explain ?? ''])) return null;
  const choices = task.choices ?? [];
  if (task.kind === 'choice' && (choices.length < 2 || !choicesBalanced(choices))) return null;
  const check = task.check;
  if (ctx.math && !(task.kind === 'word' ? !!check : checkFits(check?.result, task.solutions[0]))) return null;
  return {
    type: 'question',
    kind: task.kind as QuestionKind,
    question: task.question,
    ...(task.kind === 'choice' ? { choices } : {}),
    solutions: task.solutions,
    ...(task.answerLang ? { answerLang: task.answerLang } : {}),
    explain: lessonText(task.explain, LESSON_LIMITS.text),
    ...(check ? { check } : {}),
    source,
  };
}

function checkFits(result: string | undefined, solution: string | undefined): boolean {
  if (!result || !solution) return false;
  return checkNumber(result, solution).ok || simplify(result) === simplify(solution);
}

function cleanExample(raw: Raw, source: LessonSource, ctx: LessonContext): ExampleBlock | null {
  const problem = lessonText(raw.problem, LESSON_LIMITS.short);
  const result = lessonText(raw.result, LESSON_LIMITS.short);
  const steps = (Array.isArray(raw.steps) ? raw.steps : [])
    .slice(0, LESSON_LIMITS.steps)
    .map((s) => lessonText(s, LESSON_LIMITS.step))
    .filter(Boolean);
  if (!problem || !result || !steps.length || repeatsAny(ctx, [problem, ...steps, result])) return null;
  const check = cleanCheck(raw.check);
  if (ctx.math && !checkFits(check?.result, result)) return null;
  return { type: 'example', problem, ...langOf(raw), steps, result, ...(check ? { check } : {}), source };
}

function cleanPicture(raw: Raw, source: LessonSource, ctx: LessonContext): PictureBlock | null {
  const caption = lessonText(raw.caption, LESSON_LIMITS.short);
  if (!caption || repeatsAny(ctx, [caption])) return null;
  try {
    modelScene(raw.template, raw.values);
    return {
      type: 'picture',
      template: cleanTemplate(raw.template),
      values: record(raw.values) as ParamValues,
      caption,
      source,
    };
  } catch {
    // Why silent: a picture that does not resolve or holds answers is one dropped block, counted in `dropped`.
    return null;
  }
}

function cleanLink(raw: Raw, ctx: LessonContext): LessonBlock | null {
  const text = lessonText(raw.text, LESSON_LIMITS.short);
  if (raw.type === 'glossary') {
    const term = ctx.glossary.find((t) => simplify(t) === simplify(String(raw.term ?? '')));
    return term ? { type: 'glossary', term, text } : null;
  }
  const lessonId = typeof raw.lessonId === 'string' ? raw.lessonId : '';
  return ctx.lessons.includes(lessonId) && text ? { type: 'lesson', lessonId, text } : null;
}

export function cleanBlock(x: unknown, ctx: LessonContext): LessonBlock | null {
  const raw = record(x);
  if (raw.type === 'glossary' || raw.type === 'lesson') return cleanLink(raw, ctx);
  const source = cleanSource(raw.source, ctx);
  if (!source) return null;
  switch (raw.type) {
    case 'text':
    case 'rule': {
      const text = lessonText(raw.text, LESSON_LIMITS.text);
      return text && !repeatsAny(ctx, [text]) ? { type: raw.type, text, ...langOf(raw), source } : null;
    }
    case 'example':
      return cleanExample(raw, source, ctx);
    case 'picture':
      return cleanPicture(raw, source, ctx);
    case 'question':
      return cleanQuestion(raw, source, ctx);
    default:
      return null;
  }
}

function cleanMissing(x: unknown): MissingBlock[] {
  return (Array.isArray(x) ? x : [])
    .map((m) => ({ block: lessonText(record(m).block, 60), why: lessonText(record(m).why, LESSON_LIMITS.short) }))
    .filter((m) => m.block && m.why)
    .slice(0, LESSON_LIMITS.missing);
}

function mathOrderFits(blocks: readonly LessonBlock[]): boolean {
  const firstQuestion = blocks.findIndex((b) => b.type === 'question');
  const firstExample = blocks.findIndex((b) => b.type === 'example');
  return firstExample >= 0 && firstExample < firstQuestion && blocks.at(-1)?.type === 'question';
}

// Why throw and not shorten: a lesson without its frame, source or checked question would teach without a base.
export function cleanLesson(answer: unknown, ctx: LessonContext): LessonDraft {
  const raw = record(answer);
  const title = lessonText(raw.title, LESSON_LIMITS.title);
  const objective = lessonText(raw.objective, LESSON_LIMITS.objective);
  const purpose = lessonText(raw.purpose, LESSON_LIMITS.purpose);
  const afterwards = lessonText(raw.afterwards, LESSON_LIMITS.afterwards);
  if (!title || !objective || !purpose || !afterwards) throw new KidError(NO_FRAME);
  const mainSource = cleanMainSource(raw.mainSource, ctx);
  if (!mainSource) throw new KidError(NO_MAIN_SOURCE);
  const given = (Array.isArray(raw.blocks) ? raw.blocks : []).slice(0, LESSON_LIMITS.maxBlocks * 2);
  const blocks = given
    .map((b) => cleanBlock(b, ctx))
    .filter((b): b is LessonBlock => b !== null)
    .slice(0, LESSON_LIMITS.maxBlocks);
  if (!blocks.some((b) => b.type === 'question')) throw new KidError(NO_QUESTION);
  if (blocks.length < LESSON_LIMITS.minBlocks) throw new KidError(TOO_SHORT);
  if (ctx.math && !mathOrderFits(blocks)) throw new KidError(MATH_ORDER);
  return {
    title,
    objective,
    purpose,
    afterwards,
    mainSource,
    blocks,
    missing: cleanMissing(raw.missing),
    dropped: given.length - blocks.length,
  };
}
