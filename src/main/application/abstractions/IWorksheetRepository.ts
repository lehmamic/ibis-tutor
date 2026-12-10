// IWorksheetRepository.ts – The printed worksheets of a kid (worksheets/<id>.json), one Worksheet each. What a command
// loads or adds is saved when it succeeds.
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import type { Worksheet } from '../../domain/worksheets/Worksheet.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IWorksheetRepository extends IUnitOfWorkParticipant {
  // For a command: the same sheet every time, saved when the command succeeds. null: no such sheet.
  load(kidId: string, sheetId: string): Promise<Worksheet | null>;
  // A new sheet, saved when the command succeeds.
  add(sheet: Worksheet): void;
  // Every sheet, newest first (read only).
  list(kidId: string): Promise<WorksheetRecord[]>;
}
