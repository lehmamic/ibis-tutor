import { z } from 'zod';

import { SHEET_FOCUS, SHEET_TASKS, SHEET_TITLE_LENGTH } from '../../domain/worksheets/Worksheet.ts';
import { variantArgs } from '../content/taskArgs.ts';
import { filledList, optionalText } from '../schemas.ts';
import { makeWorksheet } from './makeWorksheet.ts';
import { withSheetArea } from './sheetArea.ts';
import type { WorksheetDeps } from './WorksheetDeps.ts';

export const composedSheetArgs = {
  stepId: z.string().optional(),
  subject: z.string().optional(),
  goalId: z.string().optional(),
  topicId: z.string().optional(),
  wholeSubject: z.boolean().optional(),
  focus: filledList(SHEET_FOCUS.items, SHEET_FOCUS.length),
  title: optionalText(SHEET_TITLE_LENGTH),
  test: z.boolean().optional(),
  minutes: z.number().optional(),
  count: z.number().int().min(SHEET_TASKS.min).max(SHEET_TASKS.max).optional(),
  variants: z
    .array(z.object({ baseTaskId: z.string(), ...variantArgs }))
    .max(SHEET_TASKS.max)
    .optional(),
};

export type ComposedSheet = z.output<z.ZodObject<typeof composedSheetArgs>>;

export type Composed = { id: string; code: string; tasks: number; test: boolean; opened: true };

export async function composeWorksheet(deps: WorksheetDeps, kidId: string, asked: ComposedSheet): Promise<Composed> {
  const input = await withSheetArea(deps, kidId, asked.stepId ? undefined : asked.subject, asked);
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
  const pdf = deps.files.pdfPath(kidId, sheet.state.id);
  await deps.afterCommit.run(kidId, () => {
    deps.opener.open(pdf);
    deps.window.news('plan');
  });
  return {
    id: sheet.state.id,
    code: sheet.state.code,
    tasks: sheet.state.tasks.length,
    test: sheet.state.test,
    opened: true,
  };
}
