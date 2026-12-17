// Why a version without a change of data: worksheets get the optional fields printedAt, missing and adding;
// old files stay valid as they are, but an older app would drop added photos and missing tasks.

import type { Migration } from './runner.ts';

export const worksheetFolder: Migration = {
  version: 24,
  name: 'worksheet folder (printedAt, missing tasks, added photos); old files stay as they are',
  run: () => Promise.resolve(),
};
