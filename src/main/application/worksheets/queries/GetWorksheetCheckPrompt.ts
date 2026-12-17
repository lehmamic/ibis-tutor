import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { fieldGuide } from '../../../domain/representations/kidScene.ts';
import { sceneOf } from '../../../domain/representations/resolve.ts';
import type { Scene } from '../../../domain/representations/types.ts';
import { missingTasksOf, scansOf } from '../../../domain/worksheets/Worksheet.ts';
import type { IAgentWording } from '../../abstractions/IAgentWording.ts';
import type { SheetToRead } from '../../abstractions/IAgentWork.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { answerInSkillFormat, LEARNER } from '../../content/orderRules.ts';
import { JOB_ID } from '../../jobs/jobSchemas.ts';
import { kidId } from '../../schemas.ts';
import { plainQuestion } from '../plainQuestion.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

export const worksheetCheckOrder = (w: IAgentWording): string =>
  `You check a filled-in worksheet of ${LEARNER} for the app Ibis Tutor. Use the skill «${w.skill('worksheet-check')}». ` +
  'Read the photos (one per page, in order; the task numbers go on across the pages) and write down, for each task number, exactly what the kid wrote. Do not judge and do not correct. ' +
  `Never copy names or other private details. ${answerInSkillFormat(w)}`;

const fieldsOf = (scene: Scene | null) => (scene ? { fields: fieldGuide(scene) } : {});

export const SHEET_GONE = 'Das Arbeitsblatt gibt es nicht mehr.';
export const NO_SCAN = 'Zu diesem Blatt gibt es noch kein Foto.';

export type WorksheetCheckPrompt = { checked: true } | SheetToRead;

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const GetWorksheetCheckPromptQuery = defineQuery<WorksheetCheckPrompt>()('GetWorksheetCheckPrompt', schema);

type Deps = Pick<WorksheetDeps, 'worksheets' | 'jobs'>;

export class GetWorksheetCheckPromptQueryHandler implements RequestHandler<Input, WorksheetCheckPrompt> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<WorksheetCheckPrompt> {
    const job = await this.deps.jobs.read(kidId, jobId);
    const sheet = job?.worksheetId ? await this.deps.worksheets.read(kidId, job.worksheetId) : null;
    if (!sheet) throw new KidError(SHEET_GONE);
    const adding = sheet.status === 'checked' ? (sheet.adding ?? []) : [];
    // Why: the sheet may have been checked already before a crash.
    if (sheet.status === 'checked' && !adding.length) return { checked: true };
    const scans = adding.length ? adding : scansOf(sheet);
    if (!scans.length) throw new KidError(NO_SCAN);
    const missing = new Set(missingTasksOf(sheet));
    const wanted = (n: number) => !adding.length || missing.has(n);
    return {
      checked: false,
      order: worksheetCheckOrder,
      sheetId: sheet.id,
      code: sheet.code,
      title: sheet.title,
      scans,
      tasks: sheet.tasks.flatMap((task, i) =>
        wanted(i + 1)
          ? [
              {
                n: i + 1,
                question: plainQuestion(task),
                kind: task.kind,
                ...(task.choices ? { choices: task.choices } : {}),
                ...fieldsOf(task.representation ? sceneOf(task.representation) : null),
              },
            ]
          : [],
      ),
    };
  }
}
