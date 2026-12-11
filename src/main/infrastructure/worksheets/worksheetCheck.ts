import fs from 'node:fs/promises';
import path from 'node:path';

import type { ClaudeAnswer } from '../../../shared/views/setup.ts';
import type { ClaudeTask, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import type { WorksheetCheckPrompt } from '../../application/worksheets/queries/GetWorksheetCheckPrompt.ts';
import { KidError } from '../../domain/KidError.ts';
import { kidFolder } from '../persistence/storage.ts';

type SheetToRead = Extract<WorksheetCheckPrompt, { checked: false }>;

export async function readScan(
  kidId: string,
  sheet: SheetToRead,
  claude: IClaudeRunner,
  listen: Pick<ClaudeTask, 'signal' | 'onActivity'> = {},
): Promise<ClaudeAnswer> {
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
  const prompt = JSON.stringify({
    sheetCode: sheet.code,
    title: sheet.title,
    file: 'worksheets/' + path.basename(scan),
    tasks: sheet.tasks,
  });
  return claude.ask({
    kind: 'worksheetCheck',
    instructions,
    prompt,
    folder: kidFolder(kidId),
    tools: ['Read', 'Skill'],
    ...listen,
  });
}
