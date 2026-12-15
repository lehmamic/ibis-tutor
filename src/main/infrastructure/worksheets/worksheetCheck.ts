import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { ClaudeAnswer } from '../../../shared/views/setup.ts';
import type { ClaudeTask, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import type { SheetToRead } from '../../application/abstractions/IClaudeWork.ts';
import { KidError } from '../../domain/KidError.ts';
import { materialTime, pdfPages } from '../jobs/pdfPages.ts';
import { kidFolder } from '../persistence/storage.ts';
import { savedScan } from './FileWorksheets.ts';

export async function readScan(
  kidId: string,
  sheet: SheetToRead,
  claude: IClaudeRunner,
  listen: Pick<ClaudeTask, 'signal' | 'onActivity'> = {},
): Promise<ClaudeAnswer> {
  const found = await Promise.all(sheet.scans.map((name) => savedScan(kidId, name)));
  const scans = found.filter((scan) => scan !== null);
  if (!scans.length || scans.length < found.length)
    throw new KidError('Das Foto des Blatts ist nicht mehr da. Gib das Blatt bitte nochmals zurück.');
  const instructions =
    'You check a filled-in worksheet of a Swiss primary school kid for the app Ibis Tutor. Use the skill «ibis:worksheet-check». ' +
    'Read the photos (one per page, in order; the task numbers go on across the pages) and write down, for each task number, exactly what the kid wrote. Do not judge and do not correct. ' +
    'Never copy names or other private details. Answer with JSON only, in the format of the skill.';
  const prompt = JSON.stringify({
    sheetCode: sheet.code,
    title: sheet.title,
    files: scans.map((scan) => 'worksheets/' + path.basename(scan)),
    tasks: sheet.tasks,
  });
  return claude.ask({
    kind: 'worksheetCheck',
    instructions,
    prompt,
    folder: kidFolder(kidId),
    tools: ['Read', 'Skill'],
    timeLimitMs: materialTime(await pagesOf(scans)),
    ...listen,
  });
}

async function pagesOf(scans: readonly string[]): Promise<number> {
  const pages = await Promise.all(
    scans.map(async (scan) => (path.extname(scan).toLowerCase() === '.pdf' ? pdfPages(await readFile(scan)) : 1)),
  );
  return pages.reduce((sum, n) => sum + n, 0);
}
