import type { WorksheetRecord } from './types.ts';
import { type CheckCount, checkCount } from './Worksheet.ts';

export type SheetSummary = CheckCount & { missing: number[]; sure: string[]; practise: string[] };

// Why a topic is sure only without a wrong task: one mistake already means the kid should practise it.
export function sheetSummary(sheet: Pick<WorksheetRecord, 'tasks' | 'check'>): SheetSummary {
  const items = sheet.check ?? [];
  const right = new Set<string>();
  const wrong = new Set<string>();
  for (const item of items) {
    const topic = sheet.tasks[item.n - 1]?.topic;
    if (!topic || item.correct === null) continue;
    (item.correct ? right : wrong).add(topic);
  }
  return {
    ...checkCount(items),
    missing: items.filter((i) => i.missing).map((i) => i.n),
    sure: [...right].filter((t) => !wrong.has(t)),
    practise: [...wrong],
  };
}
