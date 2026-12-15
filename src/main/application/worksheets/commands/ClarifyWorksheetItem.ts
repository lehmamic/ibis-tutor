import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { learnAndReward } from '../../methods/learnAndReward.ts';
import { kidId, token } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

export const clarifyItemArgs = {
  worksheetId: z.string().regex(/^ws-[a-z0-9-]+$/, 'a worksheet id looks like ws-…'),
  n: z.number().int().min(1),
  correct: z.boolean(),
};

const schema = z.object({ kidId, token: token.optional(), ...clarifyItemArgs });
type Input = z.output<typeof schema>;

export const ClarifyWorksheetItemCommand = defineCommand<string>()('ClarifyWorksheetItem', schema, {
  profileLock: true,
  ibisNews: true,
});

export class ClarifyWorksheetItemCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle({ kidId, worksheetId, n, correct }: Input): Promise<string> {
    const sheet = await this.deps.worksheets.load(kidId, worksheetId);
    if (!sheet) throw new Error('Unknown or unchecked worksheet: ' + worksheetId);
    const task = sheet.clarify(n, correct);
    const file = sheet.state.sessionFile;
    const record = file ? await this.deps.sessions.load(kidId, file) : null;
    const content = await this.deps.content.read(kidId);
    const { reward, facts } = await learnAndReward(this.deps, kidId, content, {
      tasks: [task],
      session: `${sheet.state.id}#${n}`,
      subject: sheet.state.subject,
      date: this.deps.clock.now(),
      firstTry: correct ? 1 : 0,
      secondTry: 0,
      stepsDone: 0,
    });
    record?.clarify(task, reward.total);
    if (record && correct)
      (await this.deps.progress.load(kidId)).record(
        { stars: reward.total, total: 0, correct: 0 },
        this.deps.clock.today(),
        undefined,
        facts,
      );
    return `Task ${n} counts as ${correct ? 'right' : 'wrong'} now.`;
  }
}
