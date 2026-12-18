import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentAccess } from '../../../application/abstractions/IAgent.ts';
import { FILES_ACCESS, SEARCH_ACCESS, SKILLS_ACCESS } from '../../jobs/AgentWork.ts';
import { scratchFolder } from '../../skills/scratch.ts';
import { SKILL_STORE } from '../skillStore.ts';
import { appToolsArgs, claudeTools, commonArgs, FILE_TOOLS_ALLOWED, NO_SHELL, WEB_WITH_FILES } from './claudeArgs.ts';

const APP_TOOLS = { url: 'http://127.0.0.1:7/mcp', token: 'secret', callId: 'e1' };
const LIBRARY = { ...APP_TOOLS, tools: ['find_representations', 'draw_representation'] as const };
const SCRIPTS_ONLY = { ...APP_TOOLS, tools: [] };
const SCRIPT_TOOL = 'mcp__ibis__run_skill_script';

// Why literals: these are the tool lists of every job kind, so a change shows up here.
test('each job kind gets its Claude tools; skill scripts only as the app tool, never as a shell', () => {
  const cases: [string, AgentAccess | undefined, string[], string[], boolean][] = [
    ['avatar and setup test', undefined, [], [], false],
    ['skills without the app server: no scripts', SKILLS_ACCESS, ['Skill'], ['Skill'], false],
    ['exercises, diagnosis', { ...SKILLS_ACCESS, appTools: SCRIPTS_ONLY }, ['Skill'], ['Skill', SCRIPT_TOOL], true],
    ['worksheet check', { ...FILES_ACCESS, appTools: SCRIPTS_ONLY }, ['Read', 'Skill'], ['Skill', SCRIPT_TOOL], true],
    [
      'material, revision, lesson, reference with the library',
      { ...FILES_ACCESS, appTools: LIBRARY },
      ['Read', 'Skill'],
      ['Skill', 'mcp__ibis__find_representations', 'mcp__ibis__draw_representation', SCRIPT_TOOL],
      true,
    ],
    [
      'the library without scripts',
      { readFiles: true, skills: true, appTools: LIBRARY },
      ['Read', 'Skill'],
      ['Skill', 'mcp__ibis__find_representations', 'mcp__ibis__draw_representation'],
      false,
    ],
    ['source search', SEARCH_ACCESS, ['WebSearch', 'WebFetch', 'Skill'], ['WebSearch', 'WebFetch', 'Skill'], false],
  ];
  for (const [name, access, tools, allowed, scripts] of cases)
    assert.deepEqual(claudeTools(access), { tools, allowed, scripts }, name);
});

test('a conversation reaches every app tool of its episode', () => {
  const access: AgentAccess = { readFiles: true, skills: true, skillScripts: true, appTools: APP_TOOLS };
  assert.deepEqual(claudeTools(access).allowed, ['Skill', 'mcp__ibis']);
});

test('the web never comes together with files, skill scripts or app tools', () => {
  for (const extra of [{ readFiles: true }, { skillScripts: true }, { appTools: APP_TOOLS }])
    assert.throws(() => claudeTools({ web: true, skills: true, ...extra }), { message: WEB_WITH_FILES });
});

test('the app tools go to Claude as an MCP server with the token of the episode', () => {
  assert.deepEqual(appToolsArgs(undefined), []);
  const [flag, config] = appToolsArgs(APP_TOOLS);
  assert.equal(flag, '--mcp-config');
  assert.deepEqual(JSON.parse(config), {
    mcpServers: { ibis: { type: 'http', url: APP_TOOLS.url, headers: { Authorization: 'Bearer secret' } } },
  });
});

test('a call with scripts is told to use the app tool and where to save files; one without is not', () => {
  const folder = '/data/kids/kim';
  const withScripts = commonArgs(['Skill'], ['Skill', SCRIPT_TOOL], folder, 'Check.', true);
  const prompt = withScripts[withScripts.indexOf('--system-prompt') + 1];
  assert.match(prompt, /^Check\.\n\n/);
  assert.match(prompt, /run_skill_script/);
  assert.ok(prompt.includes(`"${scratchFolder(folder)}"`));
  const without = commonArgs(['Skill'], ['Skill'], folder, 'Check.');
  assert.equal(without[without.indexOf('--system-prompt') + 1], 'Check.');
});

test('no call gets a shell, sandbox settings or a folder besides the skill store', () => {
  for (const access of [
    undefined,
    { ...FILES_ACCESS, appTools: LIBRARY },
    { ...SKILLS_ACCESS, appTools: SCRIPTS_ONLY },
    SEARCH_ACCESS,
  ]) {
    const { tools, allowed, scripts } = claudeTools(access);
    const args = commonArgs(tools, allowed, '/data/kids/kim', 'x', scripts);
    assert.ok(!args[args.indexOf('--tools') + 1].split(',').includes('Bash'));
    assert.ok(!(args[args.indexOf('--allowedTools') + 1] ?? '').includes('Bash'));
    assert.equal(args[args.indexOf('--settings') + 1], JSON.stringify({ disableAllHooks: true }));
    const folders = args.flatMap((a, i) => (args[i - 1] === '--add-dir' ? [a] : []));
    assert.ok(
      folders.every((f) => f.endsWith(SKILL_STORE)),
      folders.join(),
    );
  }
});

test('a shell in the tools is refused', () => {
  assert.throws(() => commonArgs(['Skill', 'Bash'], ['Skill'], '/k', 'x'), { message: NO_SHELL });
  assert.throws(() => commonArgs(['Read', 'Bash'], [], '/k', 'x', true), { message: NO_SHELL });
});

test('web tools together with files, a shell or an MCP tool are refused', () => {
  for (const extra of ['Read', 'Bash', 'Write', 'Edit', 'Glob', 'Grep', 'mcp__ibis__say', SCRIPT_TOOL])
    assert.throws(() => commonArgs(['WebFetch', extra], ['WebFetch'], '/k', 'x'), { message: WEB_WITH_FILES });
  assert.throws(() => commonArgs(['WebSearch'], ['Bash(python3 *)'], '/k', 'x'), { message: WEB_WITH_FILES });
  assert.throws(() => commonArgs(['WebSearch'], [SCRIPT_TOOL], '/k', 'x'), { message: WEB_WITH_FILES });
});

test('a file tool in the pre-allowed list is refused, as a name or as a rule', () => {
  for (const rule of ['Read', 'Read(/Users/x/.ssh/*)', 'Glob', 'Grep', 'Write', 'Bash', 'Bash(python3 *)'])
    assert.throws(() => commonArgs(['Read', 'Skill'], ['Skill', rule], '/k', 'x'), { message: FILE_TOOLS_ALLOWED });
});
