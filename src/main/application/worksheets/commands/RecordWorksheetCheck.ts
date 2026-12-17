import { z } from 'zod';

import { sheetContent, sheetTopic } from '../../../domain/worksheets/sheetTopic.ts';
import { checkCount, checkTitle, type SheetCheck, type Worksheet } from '../../../domain/worksheets/Worksheet.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { learnAndReward } from '../../methods/learnAndReward.ts';
import { kidId } from '../../schemas.ts';
import { countSheetTasks } from '../countSheetTasks.ts';
import { SHEET_ID } from '../sheetSchemas.ts';
import { stepForSheet } from '../stepForSheet.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

// Why unknown: this is what Claude read on the photo; the sheet judges it itself and trusts no verdict sent along.
const schema = z.object({ kidId, sheetId: SHEET_ID, answer: z.unknown() });
type Input = z.output<typeof schema>;

export const RecordWorksheetCheckCommand = defineCommand<SheetCheck | null>()('RecordWorksheetCheck', schema, {
  profileLock: true,
});

export class RecordWorksheetCheckCommandHandler implements RequestHandler<Input, SheetCheck | null> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, answer }: Input): Promise<SheetCheck | null> {
    const sheet = await this.deps.worksheets.load(kidId, sheetId);
    if (!sheet) return null;
    if (sheet.isChecked) return sheet.state.adding?.length ? this.#readAdded(kidId, sheet, answer) : null;
    const items = sheet.read(answer);
    const [book, goals, content] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.load(kidId),
      this.deps.content.read(kidId),
    ]);
    const topics = book.list();
    const tasks = sheetContent(content);
    let matched: { id: string; title: string } | undefined;
    if (!sheet.state.stepId) {
      const step = stepForSheet(
        sheet.state,
        goals.steps.map((s) => s.state),
        await this.deps.worksheets.listOpen(kidId),
        { topics, goals: goals.goals.map((g) => g.state), tasks },
      );
      if (step) {
        sheet.doesStep(step);
        matched = { id: step.id, title: step.title };
      }
    }
    const topic = sheetTopic(topics, sheet.state, tasks);
    const session = sheet.session(items, this.deps.clock.now(), topic?.id);
    const today = this.deps.clock.today();
    const step = sheet.state.stepId ? goals.step(sheet.state.stepId) : undefined;
    const { reward, facts } = await learnAndReward(this.deps, kidId, content, {
      tasks: session.tasks,
      session: sheetId,
      subject: session.subject,
      date: session.date,
      firstTry: session.correct,
      secondTry: 0,
      stepsDone: step?.isOpen ? 1 : 0,
    });
    const counted = { ...session, stars: reward.total };
    const file = this.deps.sessions.add(kidId, counted);
    const count = sheet.recordCheck(items, file, matched);
    if (step) {
      step.update(
        { status: 'done', result: { right: count.right, total: count.total, worksheetId: sheetId } },
        this.deps.clock.now(),
      );
      goals.finishIfDone(step.goalId);
    }
    (await this.deps.progress.load(kidId)).record(counted, today, undefined, {
      ...facts,
      examPrepared: !!step && goals.isPrepared(step.goalId, today),
    });
    return count;
  }

  async #readAdded(kidId: string, sheet: Worksheet, answer: unknown): Promise<SheetCheck> {
    const { tasks } = sheet.readAdded(answer);
    const s = sheet.state;
    await countSheetTasks(this.deps, kidId, sheet, tasks, `${s.id}#added`);
    const count = checkCount(s.check ?? []);
    const goals = await this.deps.goals.load(kidId);
    const step = s.stepId ? goals.step(s.stepId) : undefined;
    if (step?.state.result?.worksheetId === s.id)
      step.update({ result: { right: count.right, total: count.total, worksheetId: s.id } }, this.deps.clock.now());
    return { ...count, title: checkTitle(s.code, count) };
  }
}
