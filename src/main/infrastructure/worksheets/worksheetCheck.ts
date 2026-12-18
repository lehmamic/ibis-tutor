import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { AgentReply, AgentTask, AppToolAccess, IAgent } from '../../application/abstractions/IAgent.ts';
import type { SheetToRead } from '../../application/abstractions/IAgentWork.ts';
import { KidError } from '../../domain/KidError.ts';
import { materialTime, pdfPages } from '../jobs/pdfPages.ts';
import { kidFolder } from '../persistence/storage.ts';
import { savedScan } from './FileWorksheets.ts';

export async function readScan(
  kidId: string,
  sheet: SheetToRead,
  agent: IAgent,
  listen: Pick<AgentTask, 'jobId' | 'signal' | 'onEvent'> = {},
  appTools?: AppToolAccess,
  onFiles: (files: string[], pages: number) => Promise<void> = async () => {},
): Promise<AgentReply> {
  const found = await Promise.all(sheet.scans.map((name) => savedScan(kidId, name)));
  const scans = found.filter((scan) => scan !== null);
  if (!scans.length || scans.length < found.length)
    throw new KidError('Das Foto des Blatts ist nicht mehr da. Gib das Blatt bitte nochmals zurück.');
  const pages = await pagesOf(scans);
  await onFiles(
    scans.map((scan) => path.basename(scan)),
    pages,
  );
  const prompt = JSON.stringify({
    sheetCode: sheet.code,
    title: sheet.title,
    files: scans.map((scan) => 'worksheets/' + path.basename(scan)),
    tasks: sheet.tasks,
  });
  return agent.ask({
    kind: 'worksheetCheck',
    instructions: sheet.order(agent.wording),
    prompt,
    folder: kidFolder(kidId),
    access: { readFiles: true, skills: true, skillScripts: true, ...(appTools ? { appTools } : {}) },
    timeLimitMs: materialTime(pages),
    ...listen,
  });
}

async function pagesOf(scans: readonly string[]): Promise<number> {
  const pages = await Promise.all(
    scans.map(async (scan) => (path.extname(scan).toLowerCase() === '.pdf' ? pdfPages(await readFile(scan)) : 1)),
  );
  return pages.reduce((sum, n) => sum + n, 0);
}
