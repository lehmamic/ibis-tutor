import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Session } from '../kids/types.ts';
import type { TopicProps } from '../topics/types.ts';
import { materialOverview, type MaterialOverviewInput } from './materialOverview.ts';
import type { MaterialEntry } from './types.ts';

const entry = (id: string, over: Partial<MaterialEntry> = {}): MaterialEntry => ({
  id,
  source: 'text',
  files: [],
  jobId: 'job-' + id,
  created: '2026-12-01T08:00:00.000Z',
  subject: 'fr',
  topics: [],
  status: 'approved',
  words: 1,
  tasks: 2,
  ...over,
});

const session = (results: [string, boolean][]): Session => ({
  subject: 'fr',
  mode: 'mixed',
  date: '2026-12-02T08:00:00.000Z',
  total: results.length,
  correct: 0,
  stars: 0,
  tasks: results.map(([taskId, correct]) => ({ topic: 't', level: 1, correct, attempts: 1, taskId })),
});

const topic = (id: string, name: string, over: Partial<TopicProps> = {}) =>
  ({ id, name, subject: 'fr', ...over }) as TopicProps;

const input = (over: Partial<MaterialOverviewInput>): MaterialOverviewInput => ({
  entries: [],
  subjects: [{ id: 'fr', name: 'Französisch' }],
  goals: [],
  tasks: [],
  sessions: [],
  jobs: [],
  topics: [],
  fileName: (file) => file.replace(/^\d+-/, ''),
  ...over,
});

test('material is grouped by subject and topic, newest first, with its solve rate', () => {
  const tree = materialOverview(
    input({
      entries: [
        entry('m-1', { topicId: 'tp-old' }),
        entry('m-2', { topicId: 'tp-a', created: '2026-12-03T08:00:00.000Z', goalId: 'g-1' }),
      ],
      topics: [topic('tp-old', 'Alt', { mergedInto: 'tp-a' }), topic('tp-a', 'Familie')],
      goals: [{ id: 'g-1', title: 'Unité 2' }],
      tasks: [
        { id: 't-1', materialId: 'm-1' },
        { id: 't-2', materialId: 'm-2' },
      ],
      sessions: [
        session([
          ['t-1', true],
          ['t-1', false],
        ]),
      ],
      jobs: [{ id: 'job-m-2', title: 'Unité 2, Seite 72' }],
    }),
  );
  assert.equal(tree.length, 1);
  assert.equal(tree[0].subject, 'Französisch');
  assert.deepEqual(
    tree[0].topics.map((t) => [t.topic, t.entries.map((e) => [e.id, e.title, e.solveRate, e.goal])]),
    [
      [
        'Familie',
        [
          ['m-2', 'Unité 2, Seite 72', null, 'Unité 2'],
          ['m-1', 'Material', 0.5, undefined],
        ],
      ],
    ],
  );
});

test('without a subject, topic or title the overview gives fallback names', () => {
  const tree = materialOverview(
    input({
      entries: [
        entry('m-1', { subject: null, source: 'file', files: ['1733000000000-Seite_45.pdf'] }),
        entry('m-2', { subject: null, jobId: 'job-new', text: 'Die Brüche bis Ende Woche üben' }),
      ],
      jobs: [{ id: 'job-new', title: undefined as never, suggestedTopic: 'Brüche' }],
    }),
  );
  assert.deepEqual(
    tree.map((s) => [s.subject, s.topics.map((t) => [t.topic, t.entries.map((e) => e.title)])]),
    [
      [
        'Ohne Fach',
        [
          ['Allgemein', ['Seite_45.pdf']],
          ['Brüche (neues Thema)', ['Die Brüche bis Ende Woche üben']],
        ],
      ],
    ],
  );
});
