// Why never change this file: it shipped with 1.0.0-alpha.3; a fix is a new migration.
// Why safe to run twice: when the new folder already has data, or the old one is gone, it does nothing.

import fs from 'node:fs/promises';

import type { Migration } from './runner.ts';

async function isEmpty(folder: string): Promise<boolean> {
  try {
    return (await fs.readdir(folder)).length === 0;
  } catch {
    return true;
  }
}

export const dataFolderIbisTutor: Migration = {
  version: 1,
  name: 'move the data folder from ~/.ibis-studio to ~/.ibis-tutor',
  async run({ home, legacyHome, log }) {
    if (!legacyHome || legacyHome === home) return;
    if (await isEmpty(legacyHome)) return;
    if (!(await isEmpty(home))) {
      log(`both ${legacyHome} and ${home} have data: keeping ${home}, the old folder stays untouched`);
      return;
    }
    // Why: an empty folder would block the rename.
    await fs.rm(home, { recursive: true, force: true });
    try {
      await fs.rename(legacyHome, home);
    } catch {
      // Why copy: rename does not work across disks.
      await fs.cp(legacyHome, home, { recursive: true });
      await fs.rm(legacyHome, { recursive: true, force: true });
    }
    log(`moved ${legacyHome} to ${home}`);
  },
};
