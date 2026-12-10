import { z } from 'zod';

import { variantArgs } from '../content/taskArgs.ts';
import { makeWorksheet } from './makeWorksheet.ts';
import type { WorksheetDeps } from './WorksheetDeps.ts';

export const composedSheetArgs = {
  stepId: z.string().optional(),
  subject: z.string().optional(),
  goalId: z.string().optional(),
  topicId: z.string().optional(),
  wholeSubject: z.boolean().optional(),
  focus: z.array(z.string()).max(10).optional(),
  title: z.string().optional(),
  test: z.boolean().optional(),
  minutes: z.number().optional(),
  taskIds: z.array(z.string()).max(20),
  variants: z
    .array(z.object({ baseTaskId: z.string(), ...variantArgs }))
    .max(20)
    .optional(),
};

export type ComposedSheet = z.output<z.ZodObject<typeof composedSheetArgs>>;

export type Composed = { id: string; code: string; tasks: number; test: boolean; opened: true };

export async function composeWorksheet(deps: WorksheetDeps, kidId: string, input: ComposedSheet): Promise<Composed> {
  const step = input.stepId ? (await deps.goals.read(kidId)).step(input.stepId)?.state : undefined;
  if (input.stepId && !step) throw new Error('Unknown step: ' + input.stepId);
  const subject = step?.subject ?? input.subject;
  if (!subject) throw new Error('Give a stepId or a subject.');
  const sheet = await makeWorksheet(deps, kidId, {
    ...input,
    subject,
    title: input.title || step?.title || 'Arbeitsblatt',
    goalId: step?.goalId ?? input.goalId,
    focus: input.focus ?? step?.focus,
    minutes: input.minutes ?? step?.minutes,
    test: input.test ?? step?.kind === 'practiceTest',
  });
  deps.opener.open(deps.files.pdfPath(kidId, sheet.state.id));
  deps.window.news('plan');
  return {
    id: sheet.state.id,
    code: sheet.state.code,
    tasks: sheet.state.tasks.length,
    test: sheet.state.test,
    opened: true,
  };
}
