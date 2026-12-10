// FileWorksheets.ts – The files around a worksheet in worksheets/: the PDF (printed by the printer it is given), the
// photo it came back as, and the session files of checked sheets.
import fs from 'node:fs/promises';
import path from 'node:path';

import type { IPdfPrinter } from '../../application/abstractions/IFiles.ts';
import type { IWorksheetFiles } from '../../application/abstractions/IWorksheetFiles.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Session } from '../../domain/kids/types.ts';
import {
  FSYNC,
  kidFolder,
  readJson,
  readKidFile,
  saveSession,
  sessionPath,
  writeJson,
} from '../persistence/storage.ts';
import { worksheetHtml } from './worksheetHtml.ts';

const SCAN = /\.(jpe?g|png|heic|pdf)$/i;

const folder = (kidId: string) => path.join(kidFolder(kidId), 'worksheets');
export const worksheetPdf = (kidId: string, id: string) => path.join(folder(kidId), id + '.pdf');

export function fileWorksheets(printer: IPdfPrinter): IWorksheetFiles {
  return {
    tasks: (kidId) => readKidFile(kidId, 'tasks.json', []),
    async savePdf(kidId, sheet, { subjectName, minutes }) {
      const pdf = await printer.print(
        worksheetHtml({
          title: sheet.title,
          subject: subjectName,
          code: sheet.code,
          tasks: sheet.tasks,
          test: sheet.test,
          minutes,
        }),
      );
      await fs.mkdir(folder(kidId), { recursive: true });
      await fs.writeFile(worksheetPdf(kidId, sheet.id), pdf, { flush: FSYNC });
    },
    pdfPath: (kidId, sheetId) => worksheetPdf(kidId, sheetId),
    scanName(sheetId, uploadedName) {
      const ext = (SCAN.exec(String(uploadedName))?.[1] || '').toLowerCase();
      if (!ext) throw new KidError('Nur Fotos (JPG, PNG, HEIC) oder PDF.');
      return sheetId + '-scan.' + ext;
    },
    async saveScan(kidId, scanName, bytes) {
      await fs.mkdir(folder(kidId), { recursive: true });
      await fs.writeFile(path.join(folder(kidId), path.basename(scanName)), Buffer.from(bytes), { flush: FSYNC });
    },
    saveSession: (kidId, session) => saveSession(kidId, session),
    async addToSession(kidId, sessionFile, task, stars) {
      const file = sessionPath(kidId, sessionFile);
      const session = await readJson<Session | null>(file, null);
      if (!session) return false;
      session.tasks.push(task);
      session.total++;
      if (task.correct) {
        session.correct++;
        session.stars += stars;
      }
      await writeJson(file, session);
      return true;
    },
  };
}
