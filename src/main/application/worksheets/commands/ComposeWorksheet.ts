// ComposeWorksheet.ts – Ibis' tool create_worksheet: a sheet Ibis puts together from approved tasks and checked
// variants, for a plan step, or a free one for a goal or subject. The PDF opens for the kid. Ibis' own change: no
// news for Ibis. The errors are English: they go back to Claude, which can fix its tool call.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, toolArgs } from '../../schemas.ts';
import { makeWorksheet, type NewWorksheet } from '../makeWorksheet.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

export type ComposedSheet = Omit<NewWorksheet, 'subject' | 'title'> & { subject?: string; title?: string };

const schema = z.object({ kidId, sheet: toolArgs<ComposedSheet>() });
type Input = z.output<typeof schema>;
type Composed = { id: string; code: string; tasks: number; test: boolean; opened: true };

export const ComposeWorksheetCommand = defineCommand<Composed>()('ComposeWorksheet', schema);

export class ComposeWorksheetCommandHandler implements RequestHandler<Input, Composed> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle({ kidId, sheet: input }: Input): Promise<Composed> {
    const step = input.stepId ? (await this.deps.goals.read(kidId)).step(input.stepId)?.state : undefined;
    if (input.stepId && !step) throw new Error('Unknown step: ' + input.stepId);
    const subject = step?.subject ?? input.subject;
    if (!subject) throw new Error('Give a stepId or a subject.');
    const sheet = await makeWorksheet(this.deps, kidId, {
      ...input,
      subject,
      title: input.title || step?.title || 'Arbeitsblatt',
      goalId: step?.goalId ?? input.goalId,
      focus: input.focus ?? step?.focus,
      minutes: input.minutes ?? step?.minutes,
      test: input.test ?? step?.kind === 'practiceTest',
    });
    this.deps.opener.open(this.deps.files.pdfPath(kidId, sheet.state.id));
    this.deps.window.news('plan');
    return {
      id: sheet.state.id,
      code: sheet.state.code,
      tasks: sheet.state.tasks.length,
      test: sheet.state.test,
      opened: true,
    };
  }
}
