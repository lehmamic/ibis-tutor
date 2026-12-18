import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Job } from '../material/types.ts';
import { ContentBook } from './ContentBook.ts';
import type { Task, Word } from './types.ts';

const job = (over: Partial<Job> = {}): Job =>
  ({
    id: 'job-1',
    materialId: 'm-1',
    topicId: 'tp-a',
    topics: ['Familie'],
    subjectId: 'fr',
    subject: 'Französisch',
    title: 'Unité 2',
    status: 'approved',
    created: '',
    file: '',
    result: {
      summary: '',
      kind: 'textbook',
      words: [{ question: 'die Mutter', answer: 'la mère' }],
      tasks: [{ topic: 'Familie', level: 1, kind: 'word', question: ['q'], solutions: ['a'], explain: '', hint: '' }],
      stumblingBlocks: [],
      goals: [],
    },
    ...over,
  }) as Job;

const word = (id: string, over: Partial<Word> = {}): Word => ({ id, subject: 'fr', question: id, answer: id, ...over });
const task = (id: string, over: Partial<Task> = {}): Task => ({
  id,
  subject: 'fr',
  topic: 'Tag',
  level: 1,
  kind: 'word',
  question: [id],
  solutions: [id],
  explain: '',
  hint: '',
  ...over,
});

const ids = () => {
  let n = 0;
  return (prefix: string) => `${prefix}-${++n}`;
};

test('words and tasks of a job come in once, and after a half saved approval only what is missing', () => {
  const book = ContentBook.restore('kim', { words: [], tasks: [] });
  assert.equal(book.holdsJob(job()), false);
  book.addFromJob(job(), ids());
  book.addFromJob(job(), ids());
  assert.deepEqual(book.toFiles(), {
    words: [
      {
        id: 'w-1',
        subject: 'fr',
        question: 'die Mutter',
        answer: 'la mère',
        source: 'Unité 2',
        topic: 'Familie',
        jobId: 'job-1',
        materialId: 'm-1',
        topicId: 'tp-a',
      },
    ],
    tasks: [
      {
        topic: 'Familie',
        level: 1,
        kind: 'word',
        question: ['q'],
        solutions: ['a'],
        explain: '',
        hint: '',
        id: 't-2',
        subject: 'fr',
        source: 'Unité 2',
        jobId: 'job-1',
        materialId: 'm-1',
        topicId: 'tp-a',
      },
    ],
  });
  assert.equal(book.holdsJob(job()), true);

  const half = ContentBook.restore('kim', { words: book.toFiles().words, tasks: [] });
  assert.equal(half.holdsJob(job()), false);
  half.addFromJob(job(), ids());
  assert.deepEqual([half.words.length, half.tasks.length], [1, 1]);
});

test('a job without words or tasks is never held', () => {
  const book = ContentBook.restore('kim', { words: [], tasks: [] });
  const empty = job({ result: { ...job().result!, words: [], tasks: [] } });
  book.addFromJob(empty, ids());
  assert.equal(book.holdsJob(empty), false);
  assert.deepEqual(book.toFiles(), { words: [], tasks: [] });
});

test('material moves with its place and tag, and only its own content', () => {
  const book = ContentBook.restore('kim', {
    words: [word('w-1', { materialId: 'm-1', topicId: 'tp-a', topic: 'old' }), word('w-2', { topicId: 'tp-a' })],
    tasks: [task('t-1', { materialId: 'm-1', topicId: 'tp-a' })],
  });
  book.moveMaterial('m-1', { subjectId: 'ma', topicId: 'tp-m' }, 'Brüche');
  assert.deepEqual(
    book.words.map((w) => [w.id, w.subject, w.topicId, w.topic]),
    [
      ['w-1', 'ma', 'tp-m', 'Brüche'],
      ['w-2', 'fr', 'tp-a', undefined],
    ],
  );
  assert.deepEqual(
    book.tasks.map((t) => [t.subject, t.topicId, t.topic]),
    [['ma', 'tp-m', 'Tag']],
  );
  book.moveMaterial('m-1', { subjectId: 'fr' });
  assert.equal(book.tasks[0].topicId, undefined);
  assert.ok(book.usesSubject('fr') && !book.usesSubject('ma'));
});

test('withdrawn material takes exactly its words and tasks along', () => {
  const book = ContentBook.restore('kim', {
    words: [word('w-1', { materialId: 'm-1' }), word('w-2')],
    tasks: [task('t-1', { materialId: 'm-1' }), task('t-2', { materialId: 'm-2' })],
  });
  book.removeMaterial('m-1');
  assert.deepEqual(
    [...book.words, ...book.tasks].map((x) => x.id),
    ['w-2', 't-2'],
  );
});

test('retag follows merged topics or one material, and usesTopic sees the change', () => {
  const book = ContentBook.restore('kim', {
    words: [word('w-1', { topicId: 'tp-a' }), word('w-2', { topicId: 'tp-c' })],
    tasks: [task('t-1', { materialId: 'm-1', topicId: 'tp-c' })],
  });
  book.retag({ topics: ['tp-a'] }, 'tp-b');
  book.retag({ material: 'm-1' }, 'tp-b');
  assert.deepEqual(
    [...book.words, ...book.tasks].map((x) => x.topicId),
    ['tp-b', 'tp-c', 'tp-b'],
  );
  assert.equal(
    book.usesTopic((id) => id === 'tp-a'),
    false,
  );
  assert.equal(
    book.usesTopic((id) => id === 'tp-c'),
    true,
  );
});

test('a restored book does not change the files it came from', () => {
  const files = { words: [word('w-1', { materialId: 'm-1' })], tasks: [] };
  ContentBook.restore('kim', files).moveMaterial('m-1', { subjectId: 'ma' });
  assert.equal(files.words[0].subject, 'fr');
});

test('approved words and tasks remember the file of the material they came from', () => {
  const book = ContentBook.restore('kim', { words: [], tasks: [] });
  const result = job().result!;
  book.addFromJob(
    job({
      result: {
        ...result,
        words: result.words.map((w) => ({ ...w, file: 'seite-1.jpg' })),
        tasks: result.tasks.map((t) => ({ ...t, file: 'seite-2.jpg' })),
      },
    }),
    ids(),
  );
  assert.deepEqual([book.words[0].file, book.tasks[0].file], ['seite-1.jpg', 'seite-2.jpg']);
});

test('a new template version replaces the snapshot of every task whose values still fit', () => {
  const line = (max: number, label: string) => ({
    name: 'Strahl',
    size: [100, 40] as const,
    alt: 'Strahl',
    params: { n: { type: 'number' as const, min: 0, max } },
    draw: [{ type: 'text' as const, at: [10, 20] as const, text: label + '{n}' }],
  });
  const old = line(100, '');
  const book = ContentBook.restore('kim', {
    words: [],
    tasks: [
      task('t-1', {
        kind: 'number',
        representation: { template: old, values: { n: 40 }, source: { id: 'rt-1', version: 1 } },
      }),
      task('t-2', {
        kind: 'number',
        representation: { template: old, values: { n: 90 }, source: { id: 'rt-1', version: 1 } },
      }),
      task('t-3', { kind: 'number', representation: { template: old, values: { n: 40 } } }),
      task('t-4', {
        kind: 'number',
        original: 'job-1-0.png',
        graphic: { type: 'svg', svg: '<svg/>', alt: 'nachgezeichnet' },
      }),
    ],
  });
  const next = line(50, 'Zahl ');
  assert.equal(book.upgradeTemplate({ id: 'rt-1', version: 2, template: next }), 1);
  assert.deepEqual(
    book.tasks.map((t) => t.representation?.source?.version ?? null),
    [2, 1, null, null],
    'a task whose values no longer fit keeps its old version',
  );
  assert.equal(
    book.upgradeTemplate({ id: 'rt-1', version: 3, template: next }, { taskId: 't-4', values: { n: 7 } }),
    2,
  );
  assert.deepEqual(book.task('t-4')?.representation?.values, { n: 7 });
  assert.equal(book.task('t-4')?.graphic, undefined, 'the traced fallback goes once a template draws the task');
});

test('words keep their tags, an untagged answer takes the main language, and texts of two jobs stay apart', () => {
  const book = ContentBook.restore('kim', { words: [], tasks: [] });
  const base = job().result!;
  const listen = { lang: 'fr-FR', textId: 'l1', lines: [{ text: 'Bonjour' }] };
  const result = {
    ...base,
    words: [
      { question: 'der Wald', answer: 'forest', questionLang: 'de-CH', answerLang: 'en-GB' },
      { question: 'der See', answer: 'le lac' },
    ],
    tasks: [{ ...base.tasks[0], listen }],
  };
  const next = ids();
  book.addFromJob(job({ result }), next, 'fr-FR');
  book.addFromJob(job({ id: 'job-2', materialId: 'm-2', result }), next, 'fr-FR');
  assert.deepEqual(
    book.words.slice(0, 2).map((w) => [w.questionLang, w.answerLang]),
    [
      ['de-CH', 'en-GB'],
      [undefined, 'fr-FR'],
    ],
  );
  assert.deepEqual(
    book.tasks.map((t) => t.listen?.textId),
    ['job-1-l1', 'job-2-l1'],
  );
});

test('an untagged answer to a question in the main language stays untagged', () => {
  const book = ContentBook.restore('kim', { words: [], tasks: [] });
  const words = [{ question: 'la mère', answer: 'die Mutter', questionLang: 'fr-CH' }];
  book.addFromJob(job({ result: { ...job().result!, words } }), ids(), 'fr-FR');
  assert.deepEqual([book.words[0].questionLang, book.words[0].answerLang], ['fr-CH', undefined]);
});
