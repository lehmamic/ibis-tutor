import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { appendFile, mkdirSync } from 'node:fs';

import type { ClaudeAnswer } from '../../../shared/views/setup.ts';
import { claudeModel } from '../settings/settings.ts';
import type { MathPython } from '../setup/tools.ts';
import { mathShell } from './mathShell.ts';
import { pluginDir, scriptSkills } from './plugin.ts';

let mathPython: MathPython | null = null;
export function setMathPython(python: MathPython | null): void {
  mathPython = python;
}

export function commonArgs(
  tools: string[],
  allowed: string[],
  folder: string,
  instructions: string,
  python: MathPython | null = mathPython,
): string[] {
  const plugin = pluginDir();
  let shell = tools.includes('Skill') ? mathShell(python, scriptSkills(), plugin, folder) : null;
  // Why: without a scratch folder (disk full …) the job runs without the scripts instead of failing.
  if (shell)
    try {
      mkdirSync(shell.scratch, { recursive: true });
    } catch {
      shell = null;
    }
  const allTools = [...tools, ...(shell?.tools ?? [])];
  const allAllowed = [...allowed, ...(shell?.allowed ?? [])];
  return [
    '--system-prompt',
    shell ? `${instructions}\n\n${shell.note}` : instructions,
    '--tools',
    allTools.join(','),
    ...(allAllowed.length ? ['--allowedTools', allAllowed.join(',')] : []),
    '--no-session-persistence',
    '--strict-mcp-config',
    // Why: a kid's session must not see the parents' own skills, plugins, hooks, MCP servers or CLAUDE.md.
    '--setting-sources',
    'project',
    '--settings',
    JSON.stringify({ disableAllHooks: true, ...(shell ? { sandbox: shell.sandbox, env: shell.env } : {}) }),
    ...(plugin ? ['--plugin-dir', plugin, '--add-dir', plugin] : []),
    ...(shell ? ['--add-dir', shell.scratch] : []),
  ];
}

type ClaudeJob = {
  instructions: string;
  prompt: string;
  folder: string;
  tools?: string[];
  model?: string;
  timeLimitMs?: number;
};

export const TIME_LIMIT_MS = 120_000;

export function askClaude({
  instructions,
  prompt,
  folder,
  tools = [],
  model = claudeModel(),
  timeLimitMs = TIME_LIMIT_MS,
}: ClaudeJob): Promise<ClaudeAnswer> {
  return new Promise((resolve) => {
    const args = ['-p', prompt, '--output-format', 'json', ...commonArgs(tools, tools, folder, instructions)];
    if (model) args.push('--model', model);

    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn('claude', args, { cwd: folder, env: process.env }) as ChildProcessWithoutNullStreams;
      child.stdin.end();
    } catch {
      return resolve({ ok: false, error: 'Claude Code ist nicht installiert.' });
    }
    let out = '',
      err = '';
    const timer = setTimeout(() => {
      child.kill();
      resolve({ ok: false, error: 'Claude hat zu lange gebraucht.' });
    }, timeLimitMs);
    child.stdout.on('data', (d) => {
      out += d;
    });
    child.stderr.on('data', (d) => {
      err += d;
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolve({ ok: false, error: 'Claude Code ist nicht installiert.' });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      try {
        const json = JSON.parse(out);
        if (json.is_error || code !== 0)
          return resolve({ ok: false, error: String(json.result || err || 'Fehler').slice(0, 300) });
        resolve({ ok: true, text: String(json.result || '') });
      } catch {
        resolve({ ok: false, error: (err || out || 'Unbekannter Fehler').slice(0, 300) });
      }
    });
  });
}

export type ConversationJob = {
  instructions: string;
  folder: string;
  tools: string[];
  allowed: string[];
  mcpConfig: object;
  model?: string;
  onTurnEnd: (ok: boolean, error?: string) => void;
  onExit: (error?: string) => void;
};

export type Conversation = { send: (text: string) => void; stop: () => void };

export function startConversation(job: ConversationJob): Conversation {
  const args = [
    '-p',
    '--input-format',
    'stream-json',
    '--output-format',
    'stream-json',
    '--verbose',
    ...commonArgs(job.tools, job.allowed, job.folder, job.instructions),
    '--mcp-config',
    JSON.stringify(job.mcpConfig),
  ];
  if (job.model) args.push('--model', job.model);
  let child: ChildProcessWithoutNullStreams | null = null;
  let stopped = false,
    rest = '',
    errors = '';
  const exit = (error?: string) => {
    if (stopped) return;
    stopped = true;
    job.onExit(error);
  };
  try {
    child = spawn('claude', args, { cwd: job.folder, env: process.env }) as ChildProcessWithoutNullStreams;
  } catch {
    queueMicrotask(() => exit('Claude Code ist nicht installiert.'));
    return { send: () => {}, stop: () => {} };
  }
  child.stdout.on('data', (chunk) => {
    rest += chunk;
    let i: number;
    while ((i = rest.indexOf('\n')) >= 0) {
      const line = rest.slice(0, i).trim();
      rest = rest.slice(i + 1);
      if (!line) continue;
      if (process.env.IBIS_CLAUDE_LOG) appendFile(process.env.IBIS_CLAUDE_LOG, line + '\n', () => {});
      try {
        const event = JSON.parse(line);
        if (event.type === 'result')
          job.onTurnEnd(!event.is_error, event.is_error ? String(event.result || 'Fehler').slice(0, 300) : undefined);
      } catch {
        // Why: a line that is not JSON carries no turn result and must not stop the stream.
      }
    }
  });
  child.stderr.on('data', (d) => {
    errors = (errors + d).slice(-2000);
  });
  child.on('error', () => exit('Claude Code ist nicht installiert.'));
  child.on('close', (code) => exit(code ? (errors.trim() || 'Claude hat aufgehört.').slice(0, 300) : undefined));
  // Why: writing after the process ended must not crash the app.
  child.stdin.on('error', () => {});
  return {
    send(text) {
      if (stopped || !child) return;
      child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n');
    },
    stop() {
      if (!child || stopped) return;
      stopped = true;
      child.stdin.end();
      const c = child;
      setTimeout(() => c.kill(), 3000);
    },
  };
}

// Why: Claude sometimes writes a sentence before the JSON object.
export function jsonFromText(text: string): Record<string, unknown> | null {
  const a = text.indexOf('{'),
    b = text.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  try {
    return JSON.parse(text.slice(a, b + 1));
  } catch {
    return null;
  }
}
