import { z } from 'zod';

import type { SheetItemState, WorksheetResultItem, WorksheetResultView } from '../../../../shared/views/worksheets.ts';
import { KidError } from '../../../domain/KidError.ts';
import { sheetSummary } from '../../../domain/worksheets/sheetResult.ts';
import type { WorksheetItemResult, WorksheetRecord } from '../../../domain/worksheets/types.ts';
import { scansOf, SHEET_SCANS_MAX } from '../../../domain/worksheets/Worksheet.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { plainQuestion } from '../plainQuestion.ts';
import { SHEET_ID } from '../sheetSchemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({ kidId, sheetId: SHEET_ID });
type Input = z.output<typeof schema>;

export const GetWorksheetResultQuery = defineQuery<WorksheetResultView>()('GetWorksheetResult', schema);

const stateOf = (item: WorksheetItemResult): SheetItemState =>
  item.missing ? 'missing' : item.correct === null ? 'unsure' : item.correct ? 'right' : 'wrong';

// Why no solution for an open task: the kid types what is on the sheet first, without seeing the answer.
function itemView(sheet: WorksheetRecord, item: WorksheetItemResult): WorksheetResultItem {
  const task = sheet.tasks[item.n - 1];
  const state = stateOf(item);
  const open = state === 'unsure' || state === 'missing';
  return {
    n: item.n,
    question: task ? plainQuestion(task) : '',
    read: item.read,
    state,
    ...(!open && task ? { solution: task.solutions[0] } : {}),
    ...(item.note ? { note: item.note } : {}),
    ...(item.tag && state === 'wrong' ? { tag: item.tag } : {}),
    ...(item.diagnosis?.step ? { step: item.diagnosis.step } : {}),
  };
}

export class GetWorksheetResultQueryHandler implements RequestHandler<Input, WorksheetResultView> {
  private readonly deps: Pick<WorksheetDeps, 'worksheets' | 'files'>;

  constructor(deps: Pick<WorksheetDeps, 'worksheets' | 'files'>) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId }: Input): Promise<WorksheetResultView> {
    const sheet = await this.deps.worksheets.read(kidId, sheetId);
    if (sheet?.status !== 'checked') throw new KidError('Dieses Blatt ist noch nicht geprüft.');
    const summary = sheetSummary(sheet);
    const scans = scansOf(sheet);
    const pictures = await Promise.all(scans.map((scan) => this.deps.files.scanPicture(kidId, scan)));
    return {
      id: sheet.id,
      code: sheet.code,
      title: sheet.title,
      test: sheet.test,
      ...summary,
      items: (sheet.check ?? []).map((item) => itemView(sheet, item)),
      photos: pictures.map((picture, i) => ({ page: i + 1, ...(picture ? { picture } : {}) })),
      canAddPhotos: summary.missing.length > 0 && !sheet.adding?.length && scans.length < SHEET_SCANS_MAX,
    };
  }
}
