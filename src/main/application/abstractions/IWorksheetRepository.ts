import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import type { Worksheet } from '../../domain/worksheets/Worksheet.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IWorksheetRepository extends IUnitOfWorkParticipant {
  load(kidId: string, sheetId: string): Promise<Worksheet | null>;
  add(sheet: Worksheet): void;
  list(kidId: string): Promise<WorksheetRecord[]>;
}
