// Why never change this file once it shipped: a fix is a new migration.
// Why safe to run twice: a settings.json that already has a list of agents is left as it is.

import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

export const agents: Migration = {
  version: 21,
  name: 'settings.json keeps a list of agents; the Claude model moves into the Claude agent',
  async run({ home, log }) {
    const file = path.join(home, 'settings.json');
    const raw = await readJson<unknown>(file, null);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const { model, ...rest } = raw as Record<string, unknown>;
    if (model === undefined) return;
    const claude = typeof model === 'string' ? { id: 'claude', enabled: true, model } : { id: 'claude', enabled: true };
    const next = Array.isArray(rest.agents) ? rest : { ...rest, agents: [claude] };
    await writeJson(file, next);
    log('settings.json: model moved into agents');
  },
};
