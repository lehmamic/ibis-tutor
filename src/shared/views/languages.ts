import type { FormKind } from './content.ts';

export type LanguageTag = string;

export type LanguageProfile = {
  tag: LanguageTag;
  name: string;
  script?: string;
  letters?: string[];
  keyboard?: string[];
  form?: FormKind[];
  equalLetters?: string[][];
  articles?: string[][];
  pronunciation?: string;
  voice?: string;
};

export type LanguageRules = Pick<LanguageProfile, 'tag' | 'letters' | 'form' | 'equalLetters' | 'articles'>;

export type ListenLine = { speaker?: string; text: string };

export type Listen = {
  lang: LanguageTag;
  lines: ListenLine[];
  textId?: string;
  title?: string;
  questions?: number;
};

export type Direction = 'hear-write' | 'hear-meaning';

export type SpokenText = { lang: LanguageTag; lines: ListenLine[] };

export type HeardText = SpokenText & { playsLeft?: number };

// Why no text in it: the window never holds the solution of an open task; it gets the text only to play it.
export type ListenView = {
  lang: LanguageTag;
  title?: string;
  playsLeft?: number;
  transcript?: SpokenText;
};
