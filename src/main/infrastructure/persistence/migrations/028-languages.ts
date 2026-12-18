// Why never change this file once it shipped: a fix is a new migration.
// Why safe to run twice: only a field that is missing gets a value.
// Why the tables are written here: they say what the app did up to v27, whatever its code does later.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

type Item = Record<string, unknown>;
type Profile = { tag: string; name: string } & Item;

const GERMAN = 'de-CH';
const SLIPS = ['ligature', 'spacing', 'punctuation', 'capital'];

const PROFILES: Record<string, Profile> = {
  fr: {
    tag: 'fr-FR',
    name: 'Französisch',
    script: 'Latn',
    letters: ['é', 'è', 'ê', 'à', 'ç', 'œ', 'ë', 'ï', 'ô', "'"],
    form: SLIPS,
    articles: [
      ["l'", 'le', 'la', 'les', 'un', 'une'],
      ['mon', 'ma', 'mes'],
    ],
  },
  en: { tag: 'en-GB', name: 'Englisch', script: 'Latn', letters: ["'"], form: SLIPS, articles: [['the', 'a', 'an']] },
  de: {
    tag: GERMAN,
    name: 'Deutsch',
    script: 'Latn',
    letters: ['ä', 'ö', 'ü'],
    form: SLIPS.filter((k) => k !== 'capital'),
    articles: [['der', 'die', 'das']],
  },
  it: { tag: 'it-IT', name: 'Italienisch', script: 'Latn' },
  es: { tag: 'es-ES', name: 'Spanisch', script: 'Latn' },
  la: { tag: 'la', name: 'Latein', script: 'Latn' },
  ru: { tag: 'ru-RU', name: 'Russisch', script: 'Cyrl' },
};

const SPOKEN_KINDS: readonly unknown[] = ['choice', 'word'];

const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);

// Why silent: a folder without kids has nothing to change.
const kidsIn = (folder: string): Promise<string[]> => fs.readdir(folder).catch(() => []);

const profileOf = (subject: Item): Profile | undefined => {
  const name = typeof subject.name === 'string' ? subject.name.trim().toLowerCase() : '';
  return (
    Object.entries(PROFILES).find(([id]) => id === subject.id)?.[1] ??
    Object.values(PROFILES).find((p) => p.name.toLowerCase() === name)
  );
};

// Why untouched: a file nobody can read is not ours to write; the app reads it as empty.
async function changeList(file: string, change: (item: Item) => Item): Promise<unknown[]> {
  const before = await readJson<unknown>(file, null);
  if (!Array.isArray(before)) return [];
  const after = before.map((x: unknown) => (isItem(x) ? change(x) : x));
  if (after.some((x, i) => x !== before[i])) await writeJson(file, after);
  return after;
}

const withMissing = (item: Item, fields: Item): Item => {
  const missing = Object.entries(fields).filter(([key]) => !(key in item));
  return missing.length ? { ...item, ...Object.fromEntries(missing) } : item;
};

const plain = (x: unknown): string => (typeof x === 'string' ? x.trim().toLowerCase() : '');

async function tagKid(folder: string): Promise<void> {
  const languages = new Map<unknown, string>();
  await changeList(path.join(folder, 'subjects.json'), (subject) => {
    const profile = profileOf(subject);
    if (!profile) return subject;
    languages.set(subject.id, profile.tag);
    return withMissing(subject, { languages: [profile] });
  });
  if (!languages.size) return;
  const germanSides = new Set<string>();
  await changeList(path.join(folder, 'words.json'), (word) => {
    const answerLang = languages.get(word.subject);
    if (!answerLang) return word;
    if (answerLang !== GERMAN)
      for (const side of String(word.question ?? '').split('|')) germanSides.add(`${word.subject}/${plain(side)}`);
    return withMissing(word, { questionLang: GERMAN, answerLang });
  });
  await changeList(path.join(folder, 'tasks.json'), (task) => {
    const answerLang = languages.get(task.subject);
    const solutions = Array.isArray(task.solutions) ? task.solutions : [];
    const asksForGerman = solutions.some((s) => germanSides.has(`${task.subject}/${plain(s)}`));
    return answerLang && SPOKEN_KINDS.includes(task.kind) && !asksForGerman ? withMissing(task, { answerLang }) : task;
  });
}

export const languages: Migration = {
  version: 28,
  name: 'subjects know their languages; words and tasks name the language of each side',
  async run({ home }) {
    const kids = path.join(home, 'kids');
    for (const kid of (await kidsIn(kids)).filter((n) => /^[a-z0-9-]{1,40}$/.test(n)))
      await tagKid(path.join(kids, kid));
  },
};
