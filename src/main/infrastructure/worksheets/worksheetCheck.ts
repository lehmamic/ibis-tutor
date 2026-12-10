// worksheetCheck.ts – A filled-in worksheet comes back as a photo: Claude reads it (skill ibis:worksheet-check) and
// only writes down what the kid wrote for each task number. It does not judge: the sheet does (Worksheet.read), and
// RecordWorksheetCheck saves the result. Runs as a resumable job (infrastructure/jobs/JobRunner.ts).
import fs from 'node:fs/promises';
import path from 'node:path';

import type { ClaudeAnswer } from '../../../shared/views/setup.ts';
import type { IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import type { Task } from '../../domain/content/types.ts';
import { KidError } from '../../domain/KidError.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import { kidFolder } from '../persistence/storage.ts';

const plain = (t: Task) => t.question.map((p) => (typeof p === 'string' ? p : p.big)).join('');

export async function readScan(kidId: string, sheet: WorksheetRecord, claude: IClaudeRunner): Promise<ClaudeAnswer> {
  if (!sheet.scan) throw new KidError('Zu diesem Blatt gibt es noch kein Foto.');
  const scan = path.join(kidFolder(kidId), 'worksheets', path.basename(sheet.scan));
  try {
    await fs.access(scan);
  } catch {
    throw new KidError('Das Foto des Blatts ist nicht mehr da. Gib das Blatt bitte nochmals zurück.');
  }
  const instructions =
    'You check a filled-in worksheet of a Swiss primary school kid for the app Ibis Tutor. Use the skill «ibis:worksheet-check». ' +
    'Read the photo and write down, for each task number, exactly what the kid wrote. Do not judge and do not correct. ' +
    'Never copy names or other private details. Answer with JSON only, in the format of the skill.';
  const tasks = sheet.tasks.map((t, i) => ({
    n: i + 1,
    question: plain(t),
    kind: t.kind,
    ...(t.choices ? { choices: t.choices } : {}),
  }));
  const prompt = JSON.stringify({
    sheetCode: sheet.code,
    title: sheet.title,
    file: 'worksheets/' + path.basename(scan),
    tasks,
  });
  return claude.ask({ instructions, prompt, folder: kidFolder(kidId), tools: ['Read', 'Skill'] });
}
