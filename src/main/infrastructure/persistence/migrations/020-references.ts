// Why a version without a change of data: jobs get the kind `reference` and each kid the new file references.json;
// old files stay valid as they are, but an older app would not know the new kind.

import type { Migration } from './runner.ts';

export const references: Migration = {
  version: 20,
  name: 'reference sheets per topic (job kind reference, references.json); old files stay as they are',
  run: () => Promise.resolve(),
};
