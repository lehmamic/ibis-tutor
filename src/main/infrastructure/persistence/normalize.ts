import type { KidFileName, KidFiles } from '../../../shared/contracts/kidFiles.ts';
import type { Word } from '../../../shared/views/content.ts';
import { DEFAULT_OWN_AVATAR_NAME, OWN_AVATAR_SOURCES } from '../../domain/kids/AvatarCollection.ts';
import { storedLanguageProfiles } from '../../domain/languages/cleanLanguageProfile.ts';
import { languageTag } from '../../domain/languages/languageTag.ts';
import { storedListen } from '../../domain/languages/storedListen.ts';
import { LESSON_APPROVERS } from '../../domain/lessons/approval.ts';
import { QUESTION_KINDS } from '../../domain/lessons/cleanLesson.ts';
import { RIGHT_IN_A_ROW, SECURE_BOX } from '../../domain/methods/FlashcardBox.ts';
import { FIRST_BOX } from '../../domain/methods/streakRule.ts';
import { sceneOf } from '../../domain/representations/resolve.ts';
import { LIMIT_KINDS, SELF_RATING_LEVELS } from '../../domain/topics/types.ts';
import { SHEET_FEEDBACK_REASONS } from '../../domain/workspace/types.ts';

type Entry = Record<string, unknown>;
const isObject = (x: unknown): x is Entry => !!x && typeof x === 'object' && !Array.isArray(x);
const strings = (x: Entry, ...keys: string[]) => keys.every((k) => typeof x[k] === 'string');
const list = <T>(value: unknown, ok: (x: Entry) => boolean, fix: (x: Entry) => T = (x) => x as T): T[] | null =>
  Array.isArray(value) ? value.filter(isObject).filter(ok).map(fix) : null;
const textList = (x: unknown): string[] =>
  Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string') : [];

const limitPart = (key: string, values: string[]) => (values.length ? { [key]: values } : {});

const limitOf = (x: unknown, legacyLines: string[]) => {
  if (!isObject(x) || typeof x.text !== 'string' || !x.text.trim())
    return legacyLines.length ? { text: legacyLines.join('; ') } : undefined;
  return {
    text: x.text,
    ...limitPart(
      'kinds',
      textList(x.kinds).filter((k) => LIMIT_KINDS.some((kind) => kind === k)),
    ),
    ...limitPart('materialIds', textList(x.materialIds)),
    ...limitPart('tags', textList(x.tags)),
  };
};

// Why the old fields are read too: a goals.json that missed migration v9 must still keep its topics and lines.
const goalScope = (g: Entry) => {
  const scope = isObject(g.scope) ? g.scope : {};
  const topicIds = isObject(g.scope) ? textList(scope.topicIds) : textList(g.topicIds);
  const limit = limitOf(scope.limit, isObject(g.scope) ? [] : textList(g.topics).filter(Boolean));
  return { topicIds, ...(limit ? { limit } : {}), ...(scope.listening === true ? { listening: true } : {}) };
};

const LANGUAGE_FIELDS = ['questionLang', 'answerLang', 'lang'];

// Why only the field goes: a word without a language is still a word, it is just not read aloud.
const withoutBadTags = <T>(x: Entry): T =>
  Object.fromEntries(Object.entries(x).filter(([key, v]) => !LANGUAGE_FIELDS.includes(key) || languageTag(v))) as T;

const languagePart = (x: unknown) => {
  const languages = storedLanguageProfiles(x);
  return languages.length ? { languages } : {};
};

const hasSource = (b: Entry) => isObject(b.source) && typeof b.source.materialId === 'string';
const isPart = (p: unknown) => typeof p === 'string' || (isObject(p) && typeof p.big === 'string');
const checkPart = (c: unknown) => (isObject(c) && strings(c, 'way', 'result') ? { check: c } : {});

const LESSON_BLOCKS: Record<string, (b: Entry) => boolean> = {
  text: (b) => hasSource(b) && strings(b, 'text'),
  rule: (b) => hasSource(b) && strings(b, 'text'),
  example: (b) => hasSource(b) && strings(b, 'problem', 'result') && Array.isArray(b.steps),
  picture: (b) => hasSource(b) && strings(b, 'caption') && isObject(b.template) && isObject(b.values),
  question: (b) =>
    hasSource(b) &&
    strings(b, 'kind', 'explain') &&
    (QUESTION_KINDS as readonly unknown[]).includes(b.kind) &&
    Array.isArray(b.question) &&
    b.question.every(isPart) &&
    textList(b.solutions).length > 0,
  glossary: (b) => strings(b, 'term', 'text'),
  lesson: (b) => strings(b, 'lessonId', 'text'),
};

const isLessonBlock = (b: unknown) => isObject(b) && typeof b.type === 'string' && !!LESSON_BLOCKS[b.type]?.(b);

// Why each block by its type: the lesson page and the answer check read every field of a block.
// Why all or nothing: progress.solved holds block indexes, so dropping one block would shift the others.
export const validLessonBlocks = (blocks: unknown): boolean => Array.isArray(blocks) && blocks.every(isLessonBlock);

const lessonBlocks = (blocks: unknown) =>
  list(
    blocks,
    () => true,
    ({ check, ...b }) => ({
      ...withoutBadTags<Entry>(b),
      ...(Array.isArray(b.steps) ? { steps: textList(b.steps) } : {}),
      ...(Array.isArray(b.solutions) ? { solutions: textList(b.solutions) } : {}),
      ...(Array.isArray(b.choices) ? { choices: textList(b.choices) } : {}),
      ...checkPart(check),
    }),
  ) ?? [];

const isReferenceVersion = (v: Entry) =>
  strings(v, 'title', 'jobId') &&
  validLessonBlocks(v.blocks) &&
  (v.blocks as Entry[]).every((b) => b.type !== 'question') &&
  isObject(v.mainSource) &&
  strings(v.mainSource, 'materialId', 'label');

const missingBlocks = (x: unknown) =>
  list<Entry>(
    x,
    (m) => strings(m, 'block', 'why'),
    ({ block, why }) => ({ block, why }),
  ) ?? [];

// Why the number from the position: versions only grow, so the list order is the version order.
const referenceVersions = (versions: unknown) =>
  (list<Entry>(versions, isReferenceVersion) ?? []).map((v, i) => ({
    ...v,
    created: typeof v.created === 'string' ? v.created : '',
    by: LESSON_APPROVERS.find((a) => a === v.by) ?? 'parents',
    missing: missingBlocks(v.missing),
    dropped: typeof v.dropped === 'number' && Number.isFinite(v.dropped) ? v.dropped : 0,
    version: i + 1,
    blocks: lessonBlocks(v.blocks),
    lessonIds: textList(v.lessonIds),
  }));

const lessonProgress = (p: unknown) => {
  if (!isObject(p)) return { solved: [] };
  const solved = Array.isArray(p.solved) ? p.solved.filter((i): i is number => Number.isInteger(i)) : [];
  return { solved, ...(typeof p.finished === 'string' ? { finished: p.finished } : {}) };
};

const between = (min: number, x: unknown, max: number) =>
  Math.min(max, Math.max(min, Math.round(typeof x === 'number' && Number.isFinite(x) ? x : min)));

const learningStates = (v: Entry): KidFiles['learning.json'] =>
  Object.fromEntries(
    Object.entries(v).flatMap(([id, s]) =>
      isObject(s)
        ? [
            [
              id,
              {
                box: between(FIRST_BOX, s.box, SECURE_BOX),
                streak: between(0, s.streak, RIGHT_IN_A_ROW),
                last: typeof s.last === 'string' ? s.last : null,
                ...(typeof s.counted === 'string' ? { counted: s.counted } : {}),
                ...(s.missed === true ? { missed: true as const } : {}),
                ...(typeof s.session === 'string' ? { session: s.session } : {}),
                ...(typeof s.top === 'number' ? { top: between(FIRST_BOX, s.top, SECURE_BOX) } : {}),
              },
            ],
          ]
        : [],
    ),
  );

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const selfRatings = (v: Entry): KidFiles['ratings.json'] =>
  Object.fromEntries(
    Object.entries(v).filter(
      ([, r]) =>
        isObject(r) &&
        SELF_RATING_LEVELS.some((level) => level === r.level) &&
        typeof r.date === 'string' &&
        DAY.test(r.date),
    ),
  ) as KidFiles['ratings.json'];

const itemIdList = (x: unknown) => {
  const ids = textList(x).filter(Boolean);
  return ids.length ? { itemIds: ids } : {};
};

const missionEntry = (m: unknown) => {
  if (!isObject(m)) return null;
  if (typeof m.why === 'string')
    return { ...m, success: textList(m.success), notNow: textList(m.notNow), frame: textList(m.frame) };
  return typeof m.postponed === 'string' ? { postponed: m.postponed } : null;
};

const positive = (x: unknown): x is number => Number.isInteger(x) && (x as number) > 0;

// Why the note stays without it: the text is still a note, only its effects are gone.
const noteFeedback = (f: unknown) => {
  if (!isObject(f) || !strings(f, 'sheetId', 'code') || !SHEET_FEEDBACK_REASONS.some((r) => r === f.reason)) return {};
  const { reason, sheetId, code, n, taskId, question, level, photo } = f;
  return {
    feedback: {
      reason,
      sheetId,
      code,
      ...(positive(n) ? { n } : {}),
      ...(typeof taskId === 'string' ? { taskId } : {}),
      ...(typeof question === 'string' ? { question } : {}),
      ...(positive(level) ? { level } : {}),
      ...(typeof photo === 'string' ? { photo } : {}),
    },
  };
};

const CHECKS: { [N in KidFileName]: (value: unknown) => KidFiles[N] | null } = {
  'profile.json': (v) =>
    isObject(v) && typeof v.id === 'string'
      ? ({ badges: [], freeDays: [], about: '', ...v } as unknown as KidFiles['profile.json'])
      : null,
  'subjects.json': (v) =>
    list(
      v,
      (s) => strings(s, 'id', 'name'),
      ({ level: _level, levelSession: _levelSession, languages, listening, ...s }) =>
        ({
          color: '',
          book: '',
          material: 0,
          ...s,
          ...languagePart(languages),
          ...(listening === true ? { listening } : {}),
        }) as unknown as KidFiles['subjects.json'][number],
    ),
  'topics.json': (v) =>
    list(
      v,
      (t) => strings(t, 'id', 'subject', 'name'),
      (t) => {
        const { objectives, method, methodBy, ...rest } = t;
        const lines = textList(objectives);
        return {
          ...rest,
          status: t.status === 'done' ? 'done' : 'active',
          created: typeof t.created === 'string' ? t.created : '',
          ...(lines.length ? { objectives: lines } : {}),
          ...(typeof method === 'string' && method ? { method } : {}),
          ...(methodBy === 'ibis' || methodBy === 'parents' ? { methodBy } : {}),
        } as unknown as KidFiles['topics.json'][number];
      },
    ),
  'words.json': (v) => list(v, (w) => strings(w, 'id', 'subject', 'question', 'answer'), withoutBadTags<Word>),
  'tasks.json': (v) =>
    list(
      v,
      (t) =>
        strings(t, 'id', 'subject') &&
        Array.isArray(t.question) &&
        Array.isArray(t.solutions) &&
        (t.representation === undefined || sceneOf(t.representation) !== null) &&
        (t.listen === undefined || storedListen(t.listen) !== undefined),
      ({ listen, ...t }) => withoutBadTags({ ...t, ...(listen === undefined ? {} : { listen: storedListen(listen) }) }),
    ),
  // Why "file": an entry from before migration v7 had one "file" instead of the "files" list.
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
        const { topicIds: _ids, topics: _lines, scope: _scope, aim, ...rest } = g;
        return {
          ...rest,
          ...(typeof aim === 'string' && aim.trim() ? { aim } : {}),
          scope: goalScope(g),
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
  'learning.json': (v) => (isObject(v) ? learningStates(v) : null),
  'days.json': (v) => (isObject(v) ? (v as KidFiles['days.json']) : null),
  'missions.json': (v) =>
    isObject(v)
      ? (Object.fromEntries(
          Object.entries(v)
            .map(([subject, m]) => [subject, missionEntry(m)])
            .filter(([, m]) => m),
        ) as KidFiles['missions.json'])
      : null,
  'glossary.json': (v) =>
    list(
      v,
      (t) => strings(t, 'id', 'subject', 'term', 'definition'),
      (t) =>
        ({
          evidence: '',
          created: '',
          updated: '',
          ...t,
          avoid: textList(t.avoid),
        }) as unknown as KidFiles['glossary.json'][number],
    ),
  'sources.json': (v) =>
    isObject(v)
      ? {
          purposes: isObject(v.purposes)
            ? (Object.fromEntries(Object.entries(v.purposes).filter(([, p]) => typeof p === 'string')) as Record<
                string,
                string
              >)
            : {},
          gaps:
            list(
              v.gaps,
              (g) => strings(g, 'id', 'subject', 'text'),
              (g) => ({ by: 'ibis', created: '', ...g }) as unknown as KidFiles['sources.json']['gaps'][number],
            ) ?? [],
          contacts:
            list(
              v.contacts,
              (c) => strings(c, 'id', 'name'),
              (c) => ({ role: 'other', reach: '', ...c }) as unknown as KidFiles['sources.json']['contacts'][number],
            ) ?? [],
          rejected: Array.isArray(v.rejected) ? v.rejected.filter((r): r is string => typeof r === 'string') : [],
        }
      : null,
  'notes.json': (v) =>
    list(
      v,
      (n) => strings(n, 'id', 'text'),
      ({ topicId, feedback, created, updated, ...n }) =>
        ({
          by: 'parents',
          ...n,
          created: typeof created === 'string' ? created : '',
          updated: typeof updated === 'string' ? updated : '',
          ...(typeof topicId === 'string' && topicId ? { topicId } : {}),
          ...noteFeedback(feedback),
        }) as unknown as KidFiles['notes.json'][number],
    ),
  'records.json': (v) =>
    list(
      v,
      (r) => Number.isInteger(r.number) && strings(r, 'subject', 'kind', 'title', 'text'),
      ({ itemIds, ...r }) =>
        ({
          by: 'ibis',
          created: '',
          ...r,
          topicIds: textList(r.topicIds),
          ...itemIdList(itemIds),
        }) as unknown as KidFiles['records.json'][number],
    ),
  'ratings.json': (v) => (isObject(v) ? selfRatings(v) : null),
  'lessons.json': (v) =>
    list(
      v,
      (l) =>
        strings(l, 'id', 'subject', 'topicId', 'title', 'objective', 'jobId') &&
        validLessonBlocks(l.blocks) &&
        isObject(l.mainSource) &&
        strings(l.mainSource, 'materialId', 'label'),
      ({ focus, ...l }) =>
        ({
          purpose: '',
          afterwards: '',
          created: '',
          by: 'parents',
          status: 'ready',
          missing: [],
          dropped: 0,
          ...l,
          ...(typeof focus === 'string' ? { focus } : {}),
          blocks: lessonBlocks(l.blocks),
          progress: lessonProgress(l.progress),
        }) as unknown as KidFiles['lessons.json'][number],
    ),
  'references.json': (v) =>
    list(
      v,
      (r) => strings(r, 'id', 'subject', 'topicId') && referenceVersions(r.versions).length > 0,
      (r) =>
        ({
          ...r,
          status: r.status === 'withdrawn' ? 'withdrawn' : 'ready',
          versions: referenceVersions(r.versions),
        }) as unknown as KidFiles['references.json'][number],
    ),
  'avatars.json': (v) =>
    list(
      v,
      (a) => strings(a, 'id', 'picture') && (a.picture as string).startsWith('data:image/'),
      (a): KidFiles['avatars.json'][number] => ({
        id: a.id as string,
        picture: a.picture as string,
        name: typeof a.name === 'string' && a.name ? a.name : DEFAULT_OWN_AVATAR_NAME,
        source: OWN_AVATAR_SOURCES.find((s) => s === a.source) ?? 'drawn',
        created: typeof a.created === 'string' ? a.created : '',
      }),
    ),
};

export function normalizeKidFile<N extends KidFileName>(name: N, value: unknown, fallback: KidFiles[N]): KidFiles[N] {
  // Why identity: readKidFile hands back the fallback itself when the file is not there.
  if (value === fallback) return fallback;
  return (CHECKS[name] as (v: unknown) => KidFiles[N] | null)(value) ?? fallback;
}
