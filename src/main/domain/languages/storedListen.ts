import { languageTag } from './languageTag.ts';
import type { Listen, ListenLine } from './types.ts';

const isLine = (x: unknown): x is ListenLine => !!x && typeof (x as ListenLine).text === 'string';

export function storedListen(value: unknown): Listen | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { lang: rawLang, lines: rawLines, textId, title, questions } = value as Record<string, unknown>;
  const lang = languageTag(rawLang);
  const lines = (Array.isArray(rawLines) ? rawLines : []).filter(isLine).map(({ speaker, text }) => ({
    ...(typeof speaker === 'string' ? { speaker } : {}),
    text,
  }));
  if (!lang || !lines.length) return undefined;
  return {
    lang,
    lines,
    ...(typeof textId === 'string' ? { textId } : {}),
    ...(typeof title === 'string' ? { title } : {}),
    ...(typeof questions === 'number' ? { questions } : {}),
  };
}
