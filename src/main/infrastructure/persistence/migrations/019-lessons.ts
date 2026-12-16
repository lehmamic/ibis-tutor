// Why a version without a change of data: jobs get the kind `lesson`, plans the step kind `lesson`, and each kid the
// new file lessons.json; old files stay valid as they are, but an older app would not know the new kinds.

import type { Migration } from './runner.ts';

export const lessons: Migration = {
  version: 19,
  name: 'lessons made of blocks (job kind lesson, step kind lesson, lessons.json); old files stay as they are',
  run: () => Promise.resolve(),
};
