import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { commonArgs, FILE_TOOLS_ALLOWED, WEB_WITH_FILES } from './claudeArgs.ts';
import { mathShell, SYSTEM_READ } from './mathShell.ts';
import { installPlugin } from './plugin.ts';

const repo = path.resolve(import.meta.dirname, '../../../../..');

const python = { venv: '/cfg/python', readable: ['/cfg/python', '/base'] };

const skill = '/data/claude-plugin/skills/solve-math-rigorously';

test('mathShell: Bash only for the scripts, in a sandbox that reads only what is on its list', () => {
  const shell = mathShell(python, [skill], '/data/claude-plugin', '/data/kids/levin', 'darwin')!;
  assert.deepEqual(shell.tools, ['Bash']);
  assert.deepEqual(shell.allowed, [`Bash("${skill}/.venv/bin/python3" "${skill}/scripts/*)`]);
  assert.deepEqual(shell.sandbox, {
    enabled: true,
    autoAllowBashIfSandboxed: false,
    allowUnsandboxedCommands: false,
    filesystem: {
      denyRead: ['/'],
      allowRead: [...SYSTEM_READ, '/data/claude-plugin', '/data/kids/levin', shell.scratch, '/cfg/python', '/base'],
      denyWrite: ['/data', '/data/kids/levin'],
      allowWrite: [shell.scratch],
    },
  });
  // Why: denyWrite would win inside the kid's folder.
  assert.ok(!shell.scratch.startsWith('/data/kids/levin'));
  assert.ok(
    !SYSTEM_READ.some(
      (p) => p === '/Users' || p === '/Volumes' || p.startsWith('/private/var/folders') || p.startsWith('/private/tmp'),
    ),
  );
  assert.equal(shell.env.MPLCONFIGDIR, path.join(shell.scratch, '.matplotlib'));
  assert.match(shell.note, /may not write in the current folder/);
  assert.match(shell.note, /solve-math-rigorously\/scripts\/<script>\.py/);
});

test('mathShell: a data folder with a space: rule and note quote the paths the same way', () => {
  const spaced = '/Users/x/Mobile Documents/Ibis/claude-plugin/skills/solve-math-rigorously';
  const shell = mathShell(python, [spaced], '/p', '/k', 'darwin')!;
  const command = `"${spaced}/.venv/bin/python3" "${spaced}/scripts/`;
  assert.deepEqual(shell.allowed, [`Bash(${command}*)`]);
  assert.ok(shell.note.includes(`${command}<script>.py" <arguments>`));
});

test('mathShell: nothing without Python, without scripts or on Windows', () => {
  assert.equal(mathShell(null, [skill], '/p', '/k', 'darwin'), null);
  assert.equal(mathShell(python, [], '/p', '/k', 'darwin'), null);
  assert.equal(mathShell(python, [skill], '/p', '/k', 'win32'), null);
  assert.equal(mathShell(python, [skill], '/p', '/k', 'linux'), null);
});

test('commonArgs: jobs without skills never get Bash, and no sandbox settings', () => {
  const args = commonArgs([], [], '/k', 'Draw.', python);
  assert.equal(args[args.indexOf('--tools') + 1], '');
  assert.ok(!args.includes('--allowedTools'));
  assert.equal(args[args.indexOf('--settings') + 1], JSON.stringify({ disableAllHooks: true }));
  assert.equal(args[args.indexOf('--system-prompt') + 1], 'Draw.');
});

test('commonArgs: a call with web tools never gets the maths shell, a sandbox or a folder besides the plugin', () => {
  const tools = ['WebSearch', 'WebFetch', 'Skill'];
  const args = commonArgs(tools, tools, '/tmp/ibis-tutor-search-1', 'Search.', python);
  assert.equal(args[args.indexOf('--tools') + 1], 'WebSearch,WebFetch,Skill');
  assert.equal(args[args.indexOf('--allowedTools') + 1], 'WebSearch,WebFetch,Skill');
  assert.equal(args[args.indexOf('--settings') + 1], JSON.stringify({ disableAllHooks: true }));
  assert.equal(args[args.indexOf('--system-prompt') + 1], 'Search.');
  const folders = args.flatMap((a, i) => (args[i - 1] === '--add-dir' ? [a] : []));
  assert.ok(
    folders.every((f) => f.endsWith('claude-plugin')),
    folders.join(),
  );
  assert.ok(args.includes('--strict-mcp-config') && !args.includes('--mcp-config'));
});

test('commonArgs: web tools together with files, a shell or an MCP tool are refused', () => {
  for (const extra of ['Read', 'Bash', 'Write', 'Edit', 'Glob', 'Grep', 'mcp__ibis__say'])
    assert.throws(() => commonArgs(['WebFetch', extra], ['WebFetch'], '/k', 'x', python), { message: WEB_WITH_FILES });
  assert.throws(() => commonArgs(['WebSearch'], ['Bash(python3 *)'], '/k', 'x', python), { message: WEB_WITH_FILES });
});

test('mathShell: the sandbox of the maths scripts opens no network', () => {
  const shell = mathShell(python, [skill], '/data/claude-plugin', '/data/kids/kim', 'darwin')!;
  assert.ok(!('network' in shell.sandbox));
  assert.ok(!JSON.stringify(shell.sandbox).includes('allowedDomains'));
});

test('commonArgs: a file tool in the pre-allowed list is refused, as a name or as a rule', () => {
  for (const rule of ['Read', 'Read(/Users/x/.ssh/*)', 'Glob', 'Grep', 'Write', 'Bash', 'Bash(python3 *)'])
    assert.throws(() => commonArgs(['Read', 'Skill'], ['Skill', rule], '/k', 'x', python), {
      message: FILE_TOOLS_ALLOWED,
    });
});

test(
  'commonArgs: with the maths shell only its script rules are pre-allowed, Read stays a tool',
  { skip: process.platform !== 'darwin' },
  async () => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-plugin-'));
    await installPlugin(repo, home, path.join(home, 'python'));
    const args = commonArgs(['Read', 'Skill'], ['Skill'], path.join(home, 'kids', 'kim'), 'x', python);
    assert.equal(args[args.indexOf('--tools') + 1], 'Read,Skill,Bash');
    const allowed = args[args.indexOf('--allowedTools') + 1].split(',');
    assert.equal(allowed[0], 'Skill');
    assert.ok(allowed.slice(1).length > 0);
    assert.ok(
      allowed.slice(1).every((rule) => rule.startsWith('Bash("') && rule.includes('/scripts/')),
      allowed.join(),
    );
  },
);
