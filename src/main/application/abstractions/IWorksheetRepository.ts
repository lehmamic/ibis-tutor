import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import type { Worksheet } from '../../domain/worksheets/Worksheet.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IWorksheetRepository extends IUnitOfWorkParticipant {
  load(kidId: string, sheetId: string): Promise<Worksheet | null>;
  add(sheet: Worksheet): void;
  remove(kidId: string, sheetId: string): void;
  read(kidId: string, sheetId: string): Promise<WorksheetRecord | null>;
  list(kidId: string): Promise<WorksheetRecord[]>;
  // Why apart from list: only the command that owns the open changes may see them; queries read the files.
  listOpen(kidId: string): Promise<WorksheetRecord[]>;
}
