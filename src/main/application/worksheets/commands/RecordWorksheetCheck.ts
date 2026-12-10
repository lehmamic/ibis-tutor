// RecordWorksheetCheck.ts – Claude read a returned sheet and the sheet judged it (Worksheet.read): the result is saved
// like a practice session (stars, stumbling blocks) and ticks off the plan step. A free sheet (made without a step)
// does the next open step whose scope holds all its tasks (stepForSheet). Sent by the job that checks the sheet.
// null: the sheet is gone or was checked already (e.g. before a crash).
import { z } from 'zod';

import { sheetTopic } from '../../../../shared/views/topics.ts';
import type { WorksheetItemResult } from '../../../domain/worksheets/types.ts';
import type { CheckCount } from '../../../domain/worksheets/Worksheet.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { stepForSheet } from '../stepForSheet.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const item = z.object({
  n: z.number().int().min(1),
  read: z.string(),
  correct: z.boolean().nullable(),
  tag: z.string().optional(),
});
const schema = z.object({ kidId, sheetId: z.string().regex(/^ws-[a-z0-9-]+$/), items: z.array(item) });
type Input = z.output<typeof schema>;

export const RecordWorksheetCheckCommand = defineCommand<CheckCount | null>()('RecordWorksheetCheck', schema, {
  profileLock: true,
});

export class RecordWorksheetCheckCommandHandler implements RequestHandler<Input, CheckCount | null> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, items }: Input): Promise<CheckCount | null> {
    const sheet = await this.deps.worksheets.load(kidId, sheetId);
    if (!sheet || sheet.isChecked) return null;
    const [book, goals, tasks] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.load(kidId),
      this.deps.files.tasks(kidId),
    ]);
    const topics = book.list();
    let matched: { id: string; title: string } | undefined;
    if (!sheet.state.stepId) {
      const step = stepForSheet(
        sheet.state,
        goals.steps.map((s) => s.state),
        await this.deps.worksheets.list(kidId),
        { topics, goals: goals.goals.map((g) => g.state), tasks },
      );
      if (step) {
        sheet.doesStep(step);
        matched = { id: step.id, title: step.title };
      }
    }
    const topic = sheetTopic(topics, sheet.state, tasks); // the session counts for the sheet's topic (shared/topics.ts)
    const session = sheet.session(items as WorksheetItemResult[], this.deps.clock.now(), topic?.id);
    const file = await this.deps.files.saveSession(kidId, session);
    (await this.deps.progress.load(kidId)).record(session, this.deps.clock.today());
    const count = sheet.recordCheck(items as WorksheetItemResult[], file, matched);
    const step = sheet.state.stepId ? goals.step(sheet.state.stepId) : undefined; // a step deleted meanwhile is left alone
    if (step) {
      step.update(
        { status: 'done', result: { right: count.right, total: count.total, worksheetId: sheetId } },
        this.deps.clock.now(),
      );
      goals.finishIfDone(step.goalId);
    }
    return count;
  }
}
