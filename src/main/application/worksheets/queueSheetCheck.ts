import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import type { Worksheet } from '../../domain/worksheets/Worksheet.ts';
import type { WorksheetDeps } from './WorksheetDeps.ts';

export function queueSheetCheck(
  deps: Pick<WorksheetDeps, 'jobs' | 'clock'>,
  kidId: string,
  sheet: Worksheet,
  scans: readonly string[],
): void {
  const s = sheet.state;
  const job: Job = {
    id: deps.jobs.nextId(),
    kind: 'worksheet-check',
    worksheetId: s.id,
    file: scans[0],
    subjectId: s.subject,
    subject: s.subject,
    title: 'Blatt ' + s.code,
    status: 'running',
    created: deps.clock.now(),
  };
  deps.jobs.add(MaterialJob.queue(kidId, job, 'worksheets'));
}
