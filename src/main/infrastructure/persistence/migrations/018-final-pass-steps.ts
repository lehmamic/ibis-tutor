// Why a version without a change of data: plan steps get the new kind `finalPass`; old plans stay valid as they are,
// but an older app would not know the kind, and the higher version keeps it from opening the folder.

import type { Migration } from './runner.ts';

export const finalPassSteps: Migration = {
  version: 18,
  name: 'exam plans get a final pass over the whole scope (step kind finalPass); old plans stay as they are',
  run: () => Promise.resolve(),
};
