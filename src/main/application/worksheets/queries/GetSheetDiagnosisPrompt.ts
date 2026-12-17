import { z } from 'zod';

import { answerText } from '../../../domain/practice/checkTaskAnswer.ts';
import { mathMistakes } from '../../../domain/worksheets/Worksheet.ts';
import type { IAgentWording } from '../../abstractions/IAgentWording.ts';
import type { SheetToDiagnose } from '../../abstractions/IClaudeWork.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { plainQuestion } from '../plainQuestion.ts';
import { SHEET_ID } from '../sheetSchemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

export const diagnosisOrder = (w: IAgentWording): string =>
  `The app Ibis Tutor has checked a filled-in maths worksheet of a Swiss primary school kid. Use the skill «${w.skill('worksheet-check')}», ` +
  `section "Second step: diagnose", with «${w.skill('solve-math-rigorously')}» in the mode diagnostic. All tasks in the prompt are wrong: ` +
  `find the first wrong step of each one. The verdict of the app stands. Answer ${w.jsonOnly}, in the format of that section.`;

const schema = z.object({ kidId, sheetId: SHEET_ID });
type Input = z.output<typeof schema>;

export const GetSheetDiagnosisPromptQuery = defineQuery<SheetToDiagnose | null>()('GetSheetDiagnosisPrompt', schema);

type Deps = Pick<WorksheetDeps, 'worksheets' | 'subjects'>;

export class GetSheetDiagnosisPromptQueryHandler implements RequestHandler<Input, SheetToDiagnose | null> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId }: Input): Promise<SheetToDiagnose | null> {
    const sheet = await this.deps.worksheets.read(kidId, sheetId);
    if (sheet?.status !== 'checked' || sheet.diagnosed) return null;
    const subject = (await this.deps.subjects.read(kidId)).byId(sheet.subject);
    const wrong = mathMistakes(sheet, subject ?? { id: sheet.subject });
    if (!wrong.length) return null;
    return {
      order: diagnosisOrder,
      sheetId,
      tasks: wrong.map(({ task, item }) => ({
        n: item.n,
        question: plainQuestion(task),
        solution: task.solutions[0],
        read: answerText(task, item.read),
        ...(item.work ? { work: item.work } : {}),
      })),
    };
  }
}
