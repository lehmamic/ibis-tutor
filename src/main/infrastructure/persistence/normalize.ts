// normalize.ts – Every kid file is checked once, when it is read (storage.readKidFile).
//
// The files are plain JSON that a parent may edit by hand, or that an older version wrote. Instead of
// checking «is it a list? does the entry have an id?» everywhere, the reader gives back a clean value:
// a list is a list, broken entries are left out, missing fields get their default. A file that is not
// usable at all gives the fallback. So no page and no function crashes because of a broken file.

import type { KidFileName, KidFiles } from '../../../shared/contracts/kidFiles.ts';

type Entry = Record<string, unknown>;
const isObject = (x: unknown): x is Entry => !!x && typeof x === 'object' && !Array.isArray(x);
const strings = (x: Entry, ...keys: string[]) => keys.every((k) => typeof x[k] === 'string');
const list = <T>(value: unknown, ok: (x: Entry) => boolean, fix: (x: Entry) => T = (x) => x as T): T[] | null =>
  Array.isArray(value) ? value.filter(isObject).filter(ok).map(fix) : null;
const textList = (x: unknown): string[] =>
  Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string') : [];

// What each file must look like. null: not usable, the reader gives the fallback.
const CHECKS: { [N in KidFileName]: (value: unknown) => KidFiles[N] | null } = {
  'profile.json': (v) =>
    isObject(v) && typeof v.id === 'string'
      ? ({ badges: [], freeDays: [], ...v } as unknown as KidFiles['profile.json'])
      : null,
  'subjects.json': (v) =>
    list(
      v,
      (s) => strings(s, 'id', 'name'),
      (s) =>
        ({
          color: '',
          book: '',
          level: 1,
          material: 0,
          ...s,
          stumblingBlocks: textList(s.stumblingBlocks),
        }) as unknown as KidFiles['subjects.json'][number],
    ),
  'topics.json': (v) =>
    list(
      v,
      (t) => strings(t, 'id', 'subject', 'name'),
      (t) =>
        ({
          ...t,
          status: t.status === 'done' ? 'done' : 'active',
          created: typeof t.created === 'string' ? t.created : '',
        }) as unknown as KidFiles['topics.json'][number],
    ),
  'words.json': (v) => list(v, (w) => strings(w, 'id', 'subject', 'question', 'answer')),
  'tasks.json': (v) =>
    list(v, (t) => strings(t, 'id', 'subject') && Array.isArray(t.question) && Array.isArray(t.solutions)),
  // files: always a list (an entry from before migration v7 had one "file")
  'material.json': (v) =>
    list(
      v,
      (m) => strings(m, 'id', 'jobId', 'created'),
      (m) => {
        const { file, ...rest } = m;
        const files = textList(m.files);
        return {
          ...rest,
          files: files.length || typeof file !== 'string' || !file ? files : [file],
        } as unknown as KidFiles['material.json'][number];
      },
    ),
  'goals.json': (v) =>
    list(
      v,
      (g) => strings(g, 'id', 'subject'),
      (g) => {
        const { topicIds, ...rest } = g;
        const ids = textList(topicIds);
        return {
          ...rest,
          topics: textList(g.topics),
          ...(ids.length ? { topicIds: ids } : {}),
        } as unknown as KidFiles['goals.json'][number];
      },
    ),
  'plan.json': (v) =>
    list(
      v,
      (p) => strings(p, 'id'),
      (p) => {
        const { topicId, ...rest } = p;
        return (typeof topicId === 'string' && topicId
          ? { ...rest, topicId }
          : rest) as unknown as KidFiles['plan.json'][number];
      },
    ),
  'appointments.json': (v) => list(v, (a) => strings(a, 'id')),
  'flashcards.json': (v) => (isObject(v) ? (v as KidFiles['flashcards.json']) : null),
  'days.json': (v) => (isObject(v) ? (v as KidFiles['days.json']) : null),
};

export function normalizeKidFile<N extends KidFileName>(name: N, value: unknown, fallback: KidFiles[N]): KidFiles[N] {
  if (value === fallback) return fallback; // the file is not there
  return (CHECKS[name] as (v: unknown) => KidFiles[N] | null)(value) ?? fallback;
}
