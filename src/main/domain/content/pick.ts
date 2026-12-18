import { languageRules } from '../languages/languageRules.ts';
import { type SpokenSide, spokenSide } from '../languages/spokenSide.ts';
import type { Direction, LanguageProfile } from '../languages/types.ts';
import { directionItemId } from '../methods/direction.ts';
import type { Task, Word } from './types.ts';

type Languages = readonly LanguageProfile[] | undefined;

const CARD_TOPIC = 'Karteikasten';
const HEAR_WRITE = 'Hör zu und schreib, was du hörst.';
const HEAR_MEANING = 'Hör zu. Was heisst das?';
const OTHER_MEANINGS = 3;

const beginsWith = (answer: string): string => 'Es beginnt mit «' + answer.slice(0, 2) + '…».';

// Why at the moment of practising: a rule the parents approve later counts for every task that is there already.
export function withRules<T extends Pick<Task, 'answerLang'>>(task: T, languages: Languages): T & Pick<Task, 'rules'> {
  const rules = languageRules(languages, task.answerLang);
  return rules ? { ...task, rules } : task;
}

export function wordTask(word: Word, languages?: Languages): Task {
  const { questionLang, answerLang } = word;
  return withRules(
    {
      id: 'word-' + word.id,
      subject: word.subject,
      topic: CARD_TOPIC,
      level: 0,
      kind: 'word',
      wordId: word.id,
      question: ['Wie heisst das? ', { big: word.question, ...(questionLang ? { lang: questionLang } : {}) }],
      solutions: word.answer.split('|'),
      ...(answerLang ? { answerLang } : {}),
      explain: word.question + ' = ' + word.answer.split('|').join(' oder '),
      hint: beginsWith(word.answer),
      ...(word.topicId ? { topicId: word.topicId } : {}),
    },
    languages,
  );
}

const plain = (s: string): string => s.trim().toLowerCase();

const meansTheSame = (a: SpokenSide, b: SpokenSide): boolean =>
  plain(a.text) === plain(b.text) || a.meanings.some((m) => b.meanings.some((n) => plain(m) === plain(n)));

// Why the words that follow in the list and no random ones: the same round gives the same choices (ADR 018).
function otherMeanings(word: Word, spoken: SpokenSide, words: readonly Word[], languages: Languages): string[] {
  const at = words.findIndex((w) => w.id === word.id);
  const others: SpokenSide[] = [];
  for (const other of [...words.slice(at + 1), ...words.slice(0, Math.max(0, at))]) {
    const side = other.subject === word.subject ? spokenSide(other, languages) : null;
    if (!side || side.lang !== spoken.lang || [spoken, ...others].some((s) => meansTheSame(s, side))) continue;
    others.push(side);
    if (others.length === OTHER_MEANINGS) break;
  }
  return others.map((s) => s.meanings[0]);
}

export function heardWordTask(
  word: Word,
  direction: Direction,
  languages: Languages,
  words: readonly Word[] = [],
): Task | null {
  const spoken = spokenSide(word, languages);
  if (!spoken) return null;
  const { lang, text, meanings, meaningLang } = spoken;
  const common = {
    id: 'word-' + directionItemId(word.id, direction),
    subject: word.subject,
    topic: CARD_TOPIC,
    level: 0,
    wordId: word.id,
    direction,
    listen: { lang, lines: [{ text }] },
    explain: text + ' = ' + meanings.join(' oder '),
    ...(word.topicId ? { topicId: word.topicId } : {}),
  };
  if (direction === 'hear-write')
    return withRules<Task>(
      { ...common, kind: 'word', question: [HEAR_WRITE], solutions: [text], answerLang: lang, hint: beginsWith(text) },
      languages,
    );
  const others = otherMeanings(word, spoken, words, languages);
  const asChoice = others.length === OTHER_MEANINGS;
  return withRules<Task>(
    {
      ...common,
      kind: asChoice ? 'choice' : 'word',
      question: [HEAR_MEANING],
      ...(asChoice ? { choices: [meanings[0], ...others] } : {}),
      solutions: asChoice ? [meanings[0]] : meanings,
      ...(meaningLang ? { answerLang: meaningLang } : {}),
      hint: asChoice ? '' : beginsWith(meanings[0]),
    },
    languages,
  );
}
