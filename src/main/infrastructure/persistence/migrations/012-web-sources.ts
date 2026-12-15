// Why a version without a change of data: every new field is optional, but an older app would break on the job kinds
// of a web search and its finds, and the higher version keeps it from opening the folder.

import type { Migration } from './runner.ts';

export const webSources: Migration = {
  version: 12,
  name: 'jobs may search the web for sources and hold finds; sources.json may list rejected addresses',
  run: () => Promise.resolve(),
};
