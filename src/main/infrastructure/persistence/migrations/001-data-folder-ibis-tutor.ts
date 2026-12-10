// v0 → v1: The app is called Ibis Tutor now, so the data moves from ~/.ibis-studio to ~/.ibis-tutor.
// Shipped with 1.0.0-alpha.3. Never change this file; a fix is a new migration.
//
// Safe to run twice: when the new folder already has data, or the old one is gone, it does nothing.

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
    if (await isEmpty(legacyHome)) return; // no old data
    if (!(await isEmpty(home))) {
      log(`both ${legacyHome} and ${home} have data: keeping ${home}, the old folder stays untouched`);
      return;
    }
    await fs.rm(home, { recursive: true, force: true }); // an empty folder would block the rename
    try {
      await fs.rename(legacyHome, home);
    } catch {
      // Another disk (rename does not work there): copy, then remove the old folder.
      await fs.cp(legacyHome, home, { recursive: true });
      await fs.rm(legacyHome, { recursive: true, force: true });
    }
    log(`moved ${legacyHome} to ${home}`);
  },
};
