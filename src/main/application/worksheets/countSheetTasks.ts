import type { SessionTask } from '../../domain/kids/types.ts';
import type { Worksheet } from '../../domain/worksheets/Worksheet.ts';
import { learnAndReward } from '../methods/learnAndReward.ts';
import type { WorksheetDeps } from './WorksheetDeps.ts';

// Why apart from the check: tasks resolved after the check join the sheet's session, so stars and learning state follow.
export async function countSheetTasks(
  deps: WorksheetDeps,
  kidId: string,
  sheet: Worksheet,
  tasks: readonly SessionTask[],
  key: string,
): Promise<void> {
  if (!tasks.length) return;
  const file = sheet.state.sessionFile;
  const record = file ? await deps.sessions.load(kidId, file) : null;
  const content = await deps.content.read(kidId);
  const right = tasks.filter((t) => t.correct).length;
  const { reward, facts } = await learnAndReward(deps, kidId, content, {
    tasks,
    session: key,
    subject: sheet.state.subject,
    date: deps.clock.now(),
    firstTry: right,
    secondTry: 0,
    stepsDone: 0,
  });
  record?.add(tasks, reward.total);
  if (record && right)
    (await deps.progress.load(kidId)).record(
      { stars: reward.total, total: 0, correct: 0 },
      deps.clock.today(),
      undefined,
      facts,
    );
}
