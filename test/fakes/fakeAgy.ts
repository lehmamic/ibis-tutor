import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { AgyProgram } from '../../src/main/infrastructure/agents/antigravity/agyProgram.ts';
import type { Confine } from '../../src/main/infrastructure/agents/antigravity/agySandbox.ts';
import { LOGIN_SESSION, LOGIN_TOKEN } from '../../src/main/infrastructure/agents/antigravity/antigravityHome.ts';

const FIXTURES = path.resolve(import.meta.dirname, '..', 'fixtures', 'agy');

export const agyFixture = (name: string): string => fs.readFileSync(path.join(FIXTURES, `${name}.jsonl`), 'utf8');

export type FakeAgy = { program: AgyProgram; loginHome: string; tmp: string; folder: string };

// Why a script per test and no variable: the adapter passes agy only a few named environment variables.
export function fakeAgy(script: (fixture: (name: string) => string) => string): FakeAgy {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fake-agy-')));
  const at = (name: string) => path.join(folder, name);
  for (const dir of ['program', 'tmp']) fs.mkdirSync(at(dir));
  const command = path.join(at('program'), 'agy');
  const fixture = (name: string) => `cat '${path.join(FIXTURES, `${name}.jsonl`)}'`;
  fs.writeFileSync(command, `#!/bin/bash\n${script(fixture)}\n`, { mode: 0o755 });
  const loginHome = at('login');
  for (const file of [LOGIN_TOKEN, LOGIN_SESSION]) {
    fs.mkdirSync(path.dirname(path.join(loginHome, file)), { recursive: true });
    fs.writeFileSync(path.join(loginHome, file), 'made-up-login');
  }
  return { program: { command, folder: at('program') }, loginHome, tmp: at('tmp'), folder };
}

// Why: sandbox-exec exists only on macOS; the sandbox itself is tested in agySandbox.test.ts.
export const openConfine: Confine = (program, _folders, args) => ({ command: program.command, args });
