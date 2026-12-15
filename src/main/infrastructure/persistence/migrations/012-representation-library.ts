// Why a version without a change of data: the library (`representations/`) is new and starts empty, tasks get
// optional fields (`original`, `representation.source`) and jobs a new kind; an older app would not know the kind,
// and the higher version keeps it from opening the folder.

import type { Migration } from './runner.ts';

export const representationLibrary: Migration = {
  version: 12,
  name: 'a shared library of representation templates; tasks may carry their crop and a template reference',
  run: () => Promise.resolve(),
};
