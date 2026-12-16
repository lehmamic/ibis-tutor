import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { topic } from '../../../../../test/fakes/topics.ts';
import { GLOSSARY_FOCUS } from '../../../../shared/contracts/inputs.ts';
import { OpenPageCommand } from './OpenPage.ts';

test('Ibis opens known pages only, and none during a practice', async () => {
  const w = ibisWorld();
  await assert.rejects(
    w.tool(OpenPageCommand, { page: 'secret' as never }),
    /page: Invalid option: expected one of "today"|"plan"/,
  );
  assert.equal(await w.tool(OpenPageCommand, { page: 'plan', focus: 'g-1' }), 'Opened plan.');
  assert.deepEqual(w.talk.pages, [{ page: 'plan', focus: 'g-1' }]);
  await w.start();
  await assert.rejects(w.tool(OpenPageCommand, { page: 'plan' }, w.talk), /practising/);
});

test('Ibis opens the topic state, the subject page and its glossary only for known ids', async () => {
  const w = ibisWorld();
  w.topics.topics.push(topic('tp-a', 'fr'), topic('tp-old', 'fr', { mergedInto: 'tp-a' }));

  await w.tool(OpenPageCommand, { page: 'topic', topicId: 'tp-old' });
  await w.tool(OpenPageCommand, { page: 'subject', subjectId: 'fr' });
  await w.tool(OpenPageCommand, { page: 'glossary', topicId: 'tp-a' });
  await w.tool(OpenPageCommand, { page: 'plan', subjectId: 'fr' });

  assert.deepEqual(w.talk.pages, [
    { page: 'topic', target: { subjectId: 'fr', topicId: 'tp-a' } },
    { page: 'subject', target: { subjectId: 'fr' } },
    { page: 'glossary', focus: 'glossary', target: { subjectId: 'fr' } },
    { page: 'plan' },
  ]);
  await assert.rejects(w.tool(OpenPageCommand, { page: 'topic', topicId: 'tp-x' }), /Unknown topic tp-x/);
  await assert.rejects(w.tool(OpenPageCommand, { page: 'subject', subjectId: 'xx' }), /Unknown subject xx/);
  await assert.rejects(
    w.tool(OpenPageCommand, { page: 'topic', topicId: 'tp-a', subjectId: 'ma' }),
    /belongs to subject fr/,
  );
  assert.equal(w.talk.pages.length, 4, 'a refused call opens nothing');
});

test('the input check refuses a subject page without its id before anything is read', async () => {
  const w = ibisWorld();
  await assert.rejects(w.tool(OpenPageCommand, { page: 'topic', subjectId: 'fr' }), /needs a topicId/);
  await assert.rejects(w.tool(OpenPageCommand, { page: 'glossary' }), /glossary needs a subjectId/);
  await assert.rejects(w.tool(OpenPageCommand, { page: 'subject' }), /subject needs a subjectId/);
  assert.deepEqual(
    OpenPageCommand.schema.parse({ kidId: 'k-1', token: 't', args: { page: 'glossary', topicId: 'tp-a' } }).args,
    {
      page: 'glossary',
      topicId: 'tp-a',
      focus: GLOSSARY_FOCUS,
    },
  );
  assert.deepEqual(w.talk.pages, []);
});

test('Ibis opens the reference sheet of a topic, which needs a topicId', async () => {
  const w = ibisWorld();
  w.topics.topics.push(topic('tp-a', 'fr'), topic('tp-old', 'fr', { mergedInto: 'tp-a' }));
  await w.tool(OpenPageCommand, { page: 'reference', topicId: 'tp-old' });
  assert.deepEqual(w.talk.pages, [{ page: 'reference', target: { subjectId: 'fr', topicId: 'tp-a' } }]);
  await assert.rejects(w.tool(OpenPageCommand, { page: 'reference', subjectId: 'fr' }), /reference needs a topicId/);
});
