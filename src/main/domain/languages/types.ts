import type { FormKind } from '../practice/types.ts';

export type LanguageTag = string;

export type LanguageProfile = {
  tag: LanguageTag;
  name: string;
  script?: string;
  letters?: string[];
  keyboard?: string[];
  form?: FormKind[];
  equalLetters?: string[][];
  // Why groups: the first group is the plain article, every other one a determiner the hint names word by word.
  articles?: string[][];
  pronunciation?: string;
  voice?: string;
};

export type LanguageRules = Pick<LanguageProfile, 'tag' | 'letters' | 'form' | 'equalLetters' | 'articles'>;

export type ListenLine = { speaker?: string; text: string };

export type Listen = { lang: LanguageTag; lines: ListenLine[]; textId?: string; title?: string; questions?: number };

export const DIRECTIONS = ['hear-write', 'hear-meaning'] as const;

export type Direction = (typeof DIRECTIONS)[number];
