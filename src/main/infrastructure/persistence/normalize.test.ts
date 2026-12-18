import assert from 'node:assert/strict';
import { test } from 'node:test';

import { normalizeKidFile } from './normalize.ts';

const task = (over: object) => ({ id: 't-1', subject: 'ma', question: ['?'], solutions: ['1'], ...over });
const figure = {
  template: {
    name: 'T',
    size: [40, 20],
    alt: 'Bild',
    draw: [{ type: 'line', from: [0, 10], to: [40, 10] }],
    answers: [{ type: 'input', id: 'a', at: [20, 5], kind: 'number', answer: 2 }],
  },
  values: {},
};

test('tasks.json drops a task whose figure is broken and keeps the others', () => {
  const tasks = normalizeKidFile(
    'tasks.json',
    [
      task({ id: 't-1' }),
      task({ id: 't-2', kind: 'representation', representation: figure }),
      task({ id: 't-3', kind: 'representation', representation: {} }),
      task({ id: 't-4', kind: 'representation', representation: { ...figure, values: { constructor: 1 } } }),
    ],
    [],
  );
  assert.deepEqual(
    tasks.map((t) => t.id),
    ['t-1', 't-2'],
  );
});

test('a task keeps its hint steps, its reading and its check', () => {
  const task = {
    id: 't-1',
    subject: 'ma',
    question: ['3 · 4'],
    solutions: ['12'],
    hint: ['Zeichne', 'Zähl'],
    reading: 'unsure',
    readingNote: '3 oder 8',
    check: { way: 'reverse', result: '12' },
  };
  assert.deepEqual(normalizeKidFile('tasks.json', [task], []), [task]);
});

test('lessons.json drops a lesson with a broken block, without a job or without a readable main source', () => {
  const source = { materialId: 'm-1' };
  const good = [
    { type: 'text', text: 'gut', source },
    { type: 'question', kind: 'word', question: ['q'], solutions: ['a'], explain: '', check: 1, source },
  ];
  const lesson = (over: object) => ({
    id: 'l-1',
    subject: 'fr',
    topicId: 'tp-a',
    jobId: 'job-1',
    title: 'Familie',
    objective: 'Ziel',
    mainSource: { materialId: 'm-1', label: 'Buch' },
    blocks: good,
    ...over,
  });
  const broken = [
    { type: 'text', text: 'ohne Quelle' },
    { type: 'question', kind: 'word', question: ['q'], solutions: 'a', explain: '', source },
    { type: 'html', html: '<b>' },
    'kaputt',
  ];
  const read = normalizeKidFile(
    'lessons.json',
    [
      lesson({ focus: 7, progress: { solved: [1, 'x'] } }),
      ...broken.map((b, i) => lesson({ id: `l-b${i}`, blocks: [...good, b] })),
      lesson({ id: 'l-2', mainSource: { materialId: 'm-1' } }),
      lesson({ id: 'l-3', jobId: undefined }),
    ],
    [],
  );
  assert.deepEqual(
    read.map((l) => l.id),
    ['l-1'],
  );
  assert.equal(read[0].focus, undefined);
  assert.deepEqual(read[0].progress, { solved: [1] });
  assert.deepEqual(
    read[0].blocks.map((b) => b.type),
    ['text', 'question'],
  );
  assert.ok(!('check' in read[0].blocks[1]));
});

test('references.json drops broken versions and sheets without a version, and numbers the versions anew', () => {
  const source = { materialId: 'm-1' };
  const version = (over: object) => ({
    title: 'Familie',
    jobId: 'job-1',
    mainSource: { materialId: 'm-1', label: 'Buch' },
    blocks: [{ type: 'rule', text: 'Merke', source }],
    ...over,
  });
  const read = normalizeKidFile(
    'references.json',
    [
      {
        id: 'rf-1',
        subject: 'fr',
        topicId: 'tp-a',
        status: 'odd',
        versions: [
          version({ version: 7, lessonIds: ['l-1', 3] }),
          version({
            blocks: [{ type: 'question', kind: 'word', question: ['q'], solutions: ['a'], explain: '', source }],
          }),
          version({ mainSource: { label: 'Buch' } }),
          version({ title: 'Zwei', created: 5, by: 'nobody', missing: [{ block: 'Bild' }, 'x'], dropped: 'viel' }),
        ],
      },
      { id: 'rf-2', subject: 'fr', topicId: 'tp-b', versions: [version({ blocks: 'x' })] },
      'kaputt',
    ],
    [],
  );
  assert.deepEqual(
    read.map((r) => r.id),
    ['rf-1'],
  );
  assert.equal(read[0].status, 'ready');
  assert.deepEqual(
    read[0].versions.map((v) => [v.version, v.title, v.lessonIds]),
    [
      [1, 'Familie', ['l-1']],
      [2, 'Zwei', []],
    ],
  );
  assert.deepEqual(
    read[0].versions.map((v) => [v.created, v.by, v.missing, v.dropped]),
    [
      ['', 'parents', [], 0],
      ['', 'parents', [], 0],
    ],
  );
});

test('avatars.json keeps only pictures, with a name and a known source', () => {
  const list = normalizeKidFile(
    'avatars.json',
    [
      { id: 'av-1', picture: 'data:image/jpeg;base64,AAAA', source: 'magic' },
      { id: 'av-2', picture: 'javascript:alert(1)', name: 'Böse' },
      { id: 'av-3' },
      'broken',
    ],
    [],
  );
  assert.deepEqual(list, [
    { id: 'av-1', picture: 'data:image/jpeg;base64,AAAA', name: 'Mein Bild', created: '', source: 'drawn' },
  ]);
  assert.deepEqual(normalizeKidFile('avatars.json', 'broken', []), []);
});

test('avatars.json reads a broken name or date as the default', () => {
  const list = normalizeKidFile(
    'avatars.json',
    [{ id: 'av-1', picture: 'data:image/png;base64,AA', name: {}, created: 5, source: 'photo', extra: 1 }],
    [],
  );
  assert.deepEqual(list, [
    { id: 'av-1', picture: 'data:image/png;base64,AA', name: 'Mein Bild', source: 'photo', created: '' },
  ]);
});

test('notes.json reads a broken date as empty and keeps the note', () => {
  const note = { id: 'n-1', text: 'Mit dem Meter.', by: 'kid' };
  for (const broken of [null, 5, {}])
    assert.deepEqual(normalizeKidFile('notes.json', [{ ...note, created: broken, updated: broken }], []), [
      { ...note, created: '', updated: '' },
    ]);
});

test('notes.json drops a broken feedback and keeps the note', () => {
  const note = { id: 'n-1', text: 'Mit dem Meter.', by: 'kid', topicId: 'tp-a', created: 'd', updated: 'd' };
  const feedback = { reason: 'otherWay', sheetId: 'ws-1', code: 'A2B', n: 2, level: 3, photo: 'heft.jpg' };
  const read = (f: unknown) => normalizeKidFile('notes.json', [{ ...note, feedback: f }], [])[0];
  assert.deepEqual(read(feedback), { ...note, feedback });
  for (const broken of [null, 'x', { ...feedback, reason: 'magic' }, { ...feedback, code: 1 }])
    assert.deepEqual(read(broken), note);
  assert.deepEqual(read({ ...feedback, n: 'zwei', level: 0 }).feedback, {
    reason: 'otherWay',
    sheetId: 'ws-1',
    code: 'A2B',
    photo: 'heft.jpg',
  });
});

test('languages: a broken tag, profile or listening text never breaks a file', () => {
  const [subject] = normalizeKidFile(
    'subjects.json',
    [
      {
        id: 'fr',
        name: 'Französisch',
        languages: [{ tag: 'fr-FR', voice: 'Thomas' }, { tag: '??' }],
        listening: 'yes',
      },
    ],
    [],
  );
  assert.deepEqual(subject.languages, [{ tag: 'fr-FR', name: 'Französisch', script: 'Latn', voice: 'Thomas' }]);
  assert.equal(subject.listening, undefined);
  assert.equal('languages' in normalizeKidFile('subjects.json', [{ id: 'ma', name: 'Mathe' }], [])[0], false);

  const word = { id: 'w', subject: 'fr', question: 'der Wald', answer: 'la forêt' };
  assert.deepEqual(normalizeKidFile('words.json', [{ ...word, answerLang: 'fr-FR', questionLang: 5 }], []), [
    { ...word, answerLang: 'fr-FR' },
  ]);
  const listen = { lang: 'fr-FR', lines: [{ text: 'Bonjour' }] };
  const tasks = normalizeKidFile(
    'tasks.json',
    [task({ id: 't-1', listen }), task({ id: 't-2', listen: { lang: 'fr-FR' } }), task({ id: 't-3' })],
    [],
  );
  assert.deepEqual(
    tasks.map((t) => [t.id, t.listen]),
    [
      ['t-1', listen],
      ['t-3', undefined],
    ],
  );
  const scope = { topicIds: [], listening: true };
  assert.equal(
    normalizeKidFile('goals.json', [{ id: 'g', subject: 'fr', scope }] as never, [])[0].scope.listening,
    true,
  );
});
