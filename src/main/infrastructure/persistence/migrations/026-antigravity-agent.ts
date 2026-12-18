// Why never change this file once it shipped: a fix is a new migration.
// Why safe to run twice: a list that already names Antigravity is left as it is.
// Why only a list with Claude: in any other list Antigravity would come first, and the first agent is the fallback.

import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

export const antigravityAgent: Migration = {
  version: 26,
  name: 'the list of agents in settings.json names Antigravity, switched off',
  async run({ home, log }) {
    const file = path.join(home, 'settings.json');
    const raw = await readJson<unknown>(file, null);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const settings = raw as Record<string, unknown>;
    const { agents } = settings;
    if (!Array.isArray(agents)) return;
    const names = (id: string) => agents.some((agent: { id?: unknown } | null) => agent?.id === id);
    if (!names('claude') || names('antigravity')) return;
    await writeJson(file, { ...settings, agents: [...agents, { id: 'antigravity', enabled: false }] });
    log('settings.json: Antigravity added to agents');
  },
};
