import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedbackNote } from '../../../../../test/fakes/sheetFeedback.ts';
import { topic } from '../../../../../test/fakes/topics.ts';
import { worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { ListSheetFeedbackQuery } from './ListSheetFeedback.ts';

const KID = 'kim';

test('a topic shows its feedback, merged topics included, the subject only what no topic shows', async () => {
  const { w, mediator } = worksheetMediator();
  w.topics.topics.push(topic('tp-old', 'fr', { mergedInto: 'tp-a' }));
  w.workspace.notes.files.set(KID, [
    feedbackNote({ id: 'n-1', topicId: 'tp-a' }),
    feedbackNote({ id: 'n-2', topicId: 'tp-old', text: 'Zu schwer' }, { reason: 'tooHard' }),
    feedbackNote({ id: 'n-3' }),
    feedbackNote({ id: 'n-4', subject: 'ma' }),
    { id: 'n-5', subject: 'fr', text: 'Mag Lieder.', by: 'ibis', created: '', updated: '' },
  ]);
  const ids = async (topicId?: string) =>
    (await mediator.send(ListSheetFeedbackQuery, { kidId: KID, subjectId: 'fr', topicId })).map((f) => f.id);
  assert.deepEqual(await ids('tp-a'), ['n-2', 'n-1']);
  assert.deepEqual(await ids(), ['n-3']);
  const [hard] = await mediator.send(ListSheetFeedbackQuery, { kidId: KID, subjectId: 'fr', topicId: 'tp-a' });
  assert.deepEqual([hard.label, hard.text], ['Zu schwer', '']);
});
