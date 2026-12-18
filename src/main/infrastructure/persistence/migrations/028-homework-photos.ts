// Why a version without a change of data: every new field is optional, but an older app would break on the job kind
// of a homework photo, and the higher version keeps it from opening the folder.

import type { Migration } from './runner.ts';

export const homeworkPhotos: Migration = {
  version: 28,
  name: 'jobs may hold the transcription of a homework photo',
  run: () => Promise.resolve(),
};
