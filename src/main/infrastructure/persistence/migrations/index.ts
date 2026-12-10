// migrations/index.ts – All migrations of the data folder, in order.
//
// A new migration: add a file NNN-what-it-does.ts with version = the next number, put it at the end
// of this list, and add a test with a folder in the old format to test/migrations.test.ts.

import { dataFolderIbisTutor } from './001-data-folder-ibis-tutor.ts';
import { settingsModeKids } from './002-settings-mode-kids.ts';
import { adultProfile } from './003-adult-profile.ts';
import { dropIbisChat } from './004-drop-ibis-chat.ts';
import { topics } from './005-topics.ts';
import { sheetTopics } from './006-sheet-topics.ts';
import { materialFiles } from './007-material-files.ts';
import type { Migration } from './runner.ts';

export const MIGRATIONS: Migration[] = [
  dataFolderIbisTutor,
  settingsModeKids,
  adultProfile,
  dropIbisChat,
  topics,
  sheetTopics,
  materialFiles,
];

export type { Migration, MigrationReport } from './runner.ts';
export { migrate, readVersion } from './runner.ts';
