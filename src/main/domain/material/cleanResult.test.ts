import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanResult as clean } from './cleanResult.ts';

test('each page of one material may bring its words and tasks', async () => {
  const words = Array.from({ length: 450 }, (_, i) => ({ question: 'w' + i, answer: 'a' + i }));
  assert.equal(clean({ words }).words.length, 200);
  assert.equal(clean({ words }, 3).words.length, 450);
});

test('words and tasks keep the file they came from only when it is one of the files, and each file its problem', () => {
  const task = { kind: 'word', question: ['la mère'], solutions: ['die Mutter'], level: 1, topic: 'Familie' };
  const result = clean(
    {
      words: [
        { question: 'la mère', answer: 'die Mutter', file: 'a.jpg' },
        { question: 'le père', answer: 'der Vater', file: '../x.jpg' },
      ],
      tasks: [{ ...task, file: 'b.jpg' }, task],
      files: [{ file: 'a.jpg' }, { file: 'b.jpg', problem: 'unscharf ' + 'x'.repeat(300) }, { file: 'a.jpg' }, 'x'],
    },
    2,
    ['a.jpg', 'b.jpg'],
  );
  assert.deepEqual(
    result.words.map((w) => w.file),
    ['a.jpg', undefined],
  );
  assert.deepEqual(
    result.tasks.map((t) => t.file),
    ['b.jpg', undefined],
  );
  assert.equal(result.files?.length, 2);
  assert.equal(result.files?.[1].problem?.length, 160);
  assert.equal(clean({ files: [{ file: 'a.jpg' }] }).files, undefined);
});
