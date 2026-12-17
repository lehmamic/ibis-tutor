// Why never change this file: it has shipped; a fix is a new migration.
// Why safe to run twice: rm with force does nothing when the folder is already gone.

import fs from 'node:fs/promises';
import path from 'node:path';

import type { Migration } from './runner.ts';

const OLD_SKILL_FOLDERS = ['claude-plugin', path.join('.claude', 'skills')];

export const skillStore: Migration = {
  version: 23,
  name: 'the old skill folders (claude-plugin, .claude/skills) go away; the app writes agent-skills at start',
  async run({ home, log }) {
    for (const folder of OLD_SKILL_FOLDERS) {
      const target = path.join(home, folder);
      const there = await fs.lstat(target).then(
        () => true,
        () => false,
      );
      if (!there) continue;
      await fs.rm(target, { recursive: true, force: true });
      log(`${folder} removed`);
    }
  },
};
