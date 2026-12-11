import { z } from 'zod';

import type { Task } from '../../../domain/content/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { type FieldGuide, fieldGuide } from '../../../domain/representations/kidScene.ts';
import { sceneOf } from '../../../domain/representations/resolve.ts';
import type { Scene } from '../../../domain/representations/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { JOB_ID } from '../../jobs/commands/ApproveJob.ts';
import { kidId } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const fieldsOf = (scene: Scene | null) => (scene ? { fields: fieldGuide(scene) } : {});

export const SHEET_GONE = 'Das Arbeitsblatt gibt es nicht mehr.';
export const NO_SCAN = 'Zu diesem Blatt gibt es noch kein Foto.';

export type WorksheetCheckPrompt =
  | { checked: true }
  | {
      checked: false;
      sheetId: string;
      code: string;
      title: string;
      scan: string;
      tasks: { n: number; question: string; kind: Task['kind']; choices?: string[]; fields?: FieldGuide[] }[];
    };

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const GetWorksheetCheckPromptQuery = defineQuery<WorksheetCheckPrompt>()('GetWorksheetCheckPrompt', schema);

type Deps = Pick<WorksheetDeps, 'worksheets' | 'jobs'>;

const plain = (task: Task) => task.question.map((part) => (typeof part === 'string' ? part : part.big)).join('');

export class GetWorksheetCheckPromptQueryHandler implements RequestHandler<Input, WorksheetCheckPrompt> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<WorksheetCheckPrompt> {
    const job = await this.deps.jobs.read(kidId, jobId);
    const sheet = job?.worksheetId ? await this.deps.worksheets.read(kidId, job.worksheetId) : null;
    if (!sheet) throw new KidError(SHEET_GONE);
    // Why: the sheet may have been checked already before a crash.
    if (sheet.status === 'checked') return { checked: true };
    if (!sheet.scan) throw new KidError(NO_SCAN);
    return {
      checked: false,
      sheetId: sheet.id,
      code: sheet.code,
      title: sheet.title,
      scan: sheet.scan,
      tasks: sheet.tasks.map((task, i) => ({
        n: i + 1,
        question: plain(task),
        kind: task.kind,
        ...(task.choices ? { choices: task.choices } : {}),
        ...fieldsOf(task.representation ? sceneOf(task.representation) : null),
      })),
    };
  }
}
