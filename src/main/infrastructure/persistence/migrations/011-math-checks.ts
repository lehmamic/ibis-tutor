// Why a version without a change of data: every new field is optional, but an older app would break on hints that are lists,
// and the higher version keeps it from opening the folder.

import type { Migration } from './runner.ts';

export const mathChecks: Migration = {
  version: 11,
  name: 'tasks may carry a check, a reading and hints in steps; answers may carry a diagnosis',
  run: () => Promise.resolve(),
};
