import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import type { AgentReply } from '../../src/main/application/abstractions/IAgent.ts';
import { cleanAgents } from '../../src/main/domain/agents/agents.ts';
import type { AgentId, AgentSettings } from '../../src/main/domain/agents/types.ts';
import { antigravityAgentSetup } from '../../src/main/infrastructure/agents/antigravity/AntigravityAgentSetup.ts';
import { claudeAgentSetup } from '../../src/main/infrastructure/agents/claude/ClaudeAgentSetup.ts';
import { codexAgentSetup } from '../../src/main/infrastructure/agents/codex/CodexAgentSetup.ts';
import type { RunResult } from '../../src/main/infrastructure/agents/programs.ts';
import { AgentLimits } from '../../src/main/infrastructure/agents/roster/AgentLimits.ts';
import type { ToolsEngine } from '../../src/main/infrastructure/setup/setupEngine.ts';
import { createTools } from '../../src/main/infrastructure/setup/tools.ts';
import type { AgentTool, ToolsView } from '../../src/shared/views/setup.ts';

export type Started = {
  cmd: string;
  args: string[];
  env?: Record<string, string>;
  written: string[];
  killed: boolean;
  output(t: string): void;
  exit(code: number | null, missing?: boolean): Promise<void>;
};

export const AGY_PATH = '/home/kim/.local/bin/agy';
export const CODEX_PATH = '/home/kim/.local/bin/codex';
export const CLAUDE_PATH = '/home/kim/.local/bin/claude';

export async function fakeComputer(platform: NodeJS.Platform = 'darwin', runnable: AgentId[] = ['claude']) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-tools-'));
  const venv = path.join(dir, 'venv');
  // Why the deep path: the stamp hash keys each file by its skill folder, like the copy in the data folder.
  const requirements = path.join(dir, 'agent-skills/.agents/skills/solve-math-rigorously/scripts/requirements.txt');
  await fs.mkdir(path.dirname(requirements), { recursive: true });
  await fs.writeFile(requirements, 'sympy\n');
  const state = {
    installed: false,
    loggedIn: false,
    version: '2.1.50',
    statusOut: '' as string | null,
    python: {} as Record<string, string>,
    xcode: false,
    venvRuns: false,
    agy: null as null | { version: string; loggedIn: boolean },
    codex: null as null | { version: string; loggedIn: boolean },
    order: [{ id: 'claude', enabled: true }] as AgentSettings[],
  };
  const started: Started[] = [];
  const opened: string[] = [];
  const terminal: string[] = [];
  const paths: string[] = [];
  const agyHomes: string[] = [];
  const agyHome = path.join(dir, 'agy-home');
  const codexHome = path.join(dir, 'codex-home');
  const ok = (out: string): RunResult => ({ code: 0, out, err: '', missing: false });
  const engine: ToolsEngine = {
    platform,
    async run(cmd, args, _timeoutMs, env) {
      const missing = { code: null, out: '', err: '', missing: true };
      if (cmd === 'xcode-select')
        return args[0] === '-p' ? { code: state.xcode ? 0 : 2, out: '', err: '', missing: false } : ok('');
      if (cmd === path.join(venv, 'bin', 'python3'))
        return state.venvRuns ? ok(`${Object.values(state.python)[0] ?? '3.12.1'}\n/base/python\n`) : missing;
      if (state.python[cmd]) {
        if (cmd === '/usr/bin/python3' && !state.xcode)
          throw new Error("must not ask Apple's python3 without the command line tools");
        return ok(`${state.python[cmd]}\n/base/python\n`);
      }
      if (cmd === 'agy') {
        agyHomes.push(env?.HOME ?? 'the home of the user');
        if (!state.agy) return missing;
        if (args[0] === '--version') return ok(`${state.agy.version}\n`);
        const failed = { code: 1, out: '', err: 'Error: not signed in', missing: false };
        if (!state.agy.loggedIn) return failed;
        return args[0] === 'login' ? ok('Signed in as eltern@example.com (Google OAuth).\n') : failed;
      }
      if (cmd === 'codex') {
        if (!state.codex) return missing;
        if (args[0] === '--version') return ok(`codex-cli ${state.codex.version}\n`);
        return { ...ok(''), code: state.codex.loggedIn && env?.CODEX_HOME === codexHome ? 0 : 1 };
      }
      if (cmd !== 'claude' || !state.installed) return missing;
      if (args[0] === '--version') return ok(`${state.version} (Claude Code)\n`);
      if (state.statusOut !== '') return ok(state.statusOut ?? '');
      return ok(
        JSON.stringify({
          loggedIn: state.loggedIn,
          authMethod: state.loggedIn ? 'claude.ai' : 'none',
          ...(state.loggedIn ? { email: 'eltern@example.com' } : {}),
        }),
      );
    },
    start(cmd, args, on, env) {
      const s: Started = {
        cmd,
        args,
        env,
        written: [],
        killed: false,
        output: (t) => on.output(t),
        exit: async (code, missing = false) => {
          await on.exit(code, missing);
        },
      };
      started.push(s);
      return {
        write: (t) => s.written.push(t),
        kill: () => {
          s.killed = true;
        },
      };
    },
    openUrl: (url) => opened.push(url),
    openTerminal: async (command) => {
      terminal.push(command);
    },
    addToPath: (folder) => paths.push(folder),
    which: (name) => {
      if (name === 'agy') return state.agy ? AGY_PATH : undefined;
      if (name === 'codex') return state.codex ? CODEX_PATH : undefined;
      return state.installed ? CLAUDE_PATH : undefined;
    },
  };
  const views: ToolsView[] = [];
  const limits = new AgentLimits();
  const answer = { reply: { ok: true, text: 'OK' } as AgentReply };
  const working = { ask: async () => answer.reply };
  const tools = createTools({
    engine,
    push: (v) => views.push(v),
    python: { venv, requirements: async () => [requirements] },
    setups: [
      claudeAgentSetup({}, engine),
      antigravityAgentSetup({ programs: engine, home: agyHome }),
      codexAgentSetup({ programs: engine, home: codexHome, query: async () => ({}) }),
    ],
    adapters: Object.fromEntries(runnable.map((id) => [id, working])),
    order: () => cleanAgents(state.order),
    limits,
    fake: '',
    pythonFake: '',
  });
  return {
    tools,
    limits,
    answer,
    state,
    started,
    opened,
    terminal,
    paths,
    views,
    venv,
    requirements,
    agyHome,
    agyHomes,
    codexHome,
    last: () => views.at(-1)!,
  };
}

export const toolOf = (view: ToolsView, id: AgentId): AgentTool => view.agents.find((agent) => agent.id === id)!;
