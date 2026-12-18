import { z } from 'zod';

import type { SheetFeedbackGivenView } from '../../../../shared/views/worksheets.ts';
import { KidError } from '../../../domain/KidError.ts';
import { baseItemId } from '../../../domain/methods/stumblingBlocks.ts';
import { canonical } from '../../../domain/topics/Topic.ts';
import { sheetContent, sheetTaskTopics, sheetTopic } from '../../../domain/worksheets/sheetTopic.ts';
import type { WorksheetRecord } from '../../../domain/worksheets/types.ts';
import { NOTE_LENGTH } from '../../../domain/workspace/NoteBook.ts';
import { type NoteFeedback, SHEET_FEEDBACK_REASONS } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { optionalPhoto } from '../../material/materialSchemas.ts';
import { queueMismatch } from '../../material/queueMismatch.ts';
import { kidId, strictOneOf, text } from '../../schemas.ts';
import { plainQuestion } from '../plainQuestion.ts';
import { sheetFeedbackView } from '../sheetFeedbackView.ts';
import { SHEET_ID } from '../sheetSchemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const QUESTION_LENGTH = 200;

const schema = z.object({
  kidId,
  sheetId: SHEET_ID,
  n: z.number().int().min(1).optional(),
  reason: strictOneOf(SHEET_FEEDBACK_REASONS),
  text: text(NOTE_LENGTH),
  photo: optionalPhoto,
});
type Input = z.output<typeof schema>;

export const GiveSheetFeedbackCommand = defineCommand<SheetFeedbackGivenView>()('GiveSheetFeedback', schema, {
  contentLock: () => true,
});

type Deps = Pick<
  WorksheetDeps,
  'worksheets' | 'topics' | 'content' | 'notes' | 'material' | 'materials' | 'jobs' | 'subjects' | 'clock' | 'ids'
>;

type Target = Pick<NoteFeedback, 'n' | 'taskId' | 'question' | 'level'>;

function targetOf(sheet: WorksheetRecord, n: number | undefined): Target {
  if (n === undefined) {
    const levels = sheet.tasks.map((t) => t.level);
    return levels.length ? { level: Math.round(levels.reduce((sum, l) => sum + l, 0) / levels.length) } : {};
  }
  const task = sheet.tasks[n - 1];
  if (!task) throw new KidError('Diese Aufgabe gibt es auf dem Blatt nicht.');
  return {
    n,
    taskId: baseItemId(task.wordId ?? task.id),
    question: plainQuestion(task).slice(0, QUESTION_LENGTH),
    level: task.level,
  };
}

export class GiveSheetFeedbackCommandHandler implements RequestHandler<Input, SheetFeedbackGivenView> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, n, reason, text, photo }: Input): Promise<SheetFeedbackGivenView> {
    const sheet = await this.deps.worksheets.read(kidId, sheetId);
    if (sheet?.status !== 'checked') throw new KidError('Dieses Blatt ist noch nicht geprüft.');
    const target = targetOf(sheet, n);
    const [book, content] = await Promise.all([this.deps.topics.read(kidId), this.deps.content.read(kidId)]);
    const topics = book.list();
    const tasks = sheetContent(content);
    const topic =
      n === undefined
        ? sheetTopic(topics, sheet, tasks)
        : canonical(topics, sheetTaskTopics(sheet, tasks)[n - 1] ?? sheet.topicId);
    const [saved] = photo ? this.deps.material.addUpload(kidId, photo.slice(0, 1)) : [];
    const note = (await this.deps.notes.load(kidId)).addFeedback(
      { subject: topic?.subject ?? sheet.subject, ...(topic ? { topicId: topic.id } : {}) },
      { reason, sheetId, code: sheet.code, ...target, ...(saved ? { photo: saved } : {}) },
      text,
      { id: this.deps.ids.newId('note'), now: this.deps.clock.now() },
    );
    const revising =
      reason === 'looksDifferent' &&
      !!target.taskId &&
      (await queueMismatch(this.deps, kidId, { taskId: target.taskId, by: 'kid', photo: saved })) === 'queued';
    return { feedback: sheetFeedbackView(note, topics)[0], revising };
  }
}
