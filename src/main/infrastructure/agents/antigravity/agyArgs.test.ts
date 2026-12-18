import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentAccess } from '../../../application/abstractions/IAgent.ts';
import { FILES_ACCESS, SKILLS_ACCESS } from '../../jobs/AgentWork.ts';
import { agentFile, agyArgs, agySettings, agyTools, appServerConfig } from './agyArgs.ts';

const APP_TOOLS = { url: 'http://127.0.0.1:7/mcp', token: 'secret', callId: 'episode-1' };
const FOLDERS = { workspace: '/e/workspace', settings: '/e/settings.json' };

test('each job kind gets at most read_file, and finish only with a schema', () => {
  const cases: [string, AgentAccess, boolean, string[]][] = [
    ['avatar', {}, false, []],
    ['exercises', { ...SKILLS_ACCESS, appTools: APP_TOOLS }, false, ['read_file']],
    ['worksheet, material, lesson, talk', { ...FILES_ACCESS, appTools: APP_TOOLS }, false, ['read_file']],
    ['with a schema', FILES_ACCESS, true, ['read_file', 'finish']],
    ['only a schema', {}, true, ['finish']],
  ];
  for (const [name, access, schema, tools] of cases) assert.deepEqual(agyTools(access, schema), tools, name);
});

test('the agent file is the main agent, names its tools and carries the instructions', () => {
  const file = agentFile('Be Ibis.', ['read_file'], { readFiles: true }, '/kids/kim');
  assert.match(file, /^---\nname: ibis-tutor\n/);
  assert.match(file, /\nmainAgent: true\nsubagent: false\ntools: \[read_file\]\n---\nBe Ibis\.\n/);
  assert.match(file, /The current folder is "\/kids\/kim"/);
});

test('the note about skill scripts stands only where scripts are granted', () => {
  const scripts = { ...SKILLS_ACCESS, appTools: APP_TOOLS };
  assert.match(agentFile('Be Ibis.', [], scripts, '/kids/kim'), /run_skill_script/);
  assert.doesNotMatch(agentFile('Be Ibis.', [], SKILLS_ACCESS, '/kids/kim'), /run_skill_script|current folder/);
});

test('all app tools give one rule, named tools a rule each, no app tools none', () => {
  const allowed = (access: AgentAccess) =>
    (agySettings(access, []) as { permissions: { allow: string[] } }).permissions.allow;
  assert.deepEqual(allowed({ appTools: APP_TOOLS }), ['mcp(ibis_ibis/*)']);
  assert.deepEqual(allowed({ ...SKILLS_ACCESS, appTools: { ...APP_TOOLS, tools: ['find_representations'] } }), [
    'mcp(ibis_ibis/find_representations)',
    'mcp(ibis_ibis/run_skill_script)',
  ]);
  assert.deepEqual(allowed({ appTools: { ...APP_TOOLS, tools: [] } }), []);
  assert.deepEqual(allowed({}), []);
});

test('the settings deny the files the agent must not read', () => {
  assert.deepEqual(agySettings({}, ['/login']), { permissions: { allow: [], deny: ['read_file(/login)'] } });
});

test('the app server gets the token of the episode as a bearer token', () => {
  assert.deepEqual(appServerConfig(APP_TOOLS), {
    mcpServers: { ibis: { url: APP_TOOLS.url, headers: { Authorization: 'Bearer secret' } } },
  });
});

test('every call uses its own server, takes no slash command and runs as the Ibis agent', () => {
  const args = agyArgs({ ...FOLDERS, store: '/store', prompt: '/help me' });
  assert.deepEqual(args.slice(0, 2), ['--no-server', '--disable-slash-commands']);
  assert.match(args.join(' '), / --add-dir \/store --add-dir \/e\/workspace --agent ibis-tutor /);
  assert.equal(args.at(-1), '-p=/help me');
});

test('without a prompt the turns come as stream-json', () => {
  assert.deepEqual(agyArgs(FOLDERS).slice(-3), ['--input-format', 'stream-json', '-p=']);
});

test('the effort is left out for a model whose name already has one', () => {
  const both = agyArgs({ ...FOLDERS, model: 'gemini-4-hydrogen', effort: 'high' }).join(' ');
  assert.match(both, /--model gemini-4-hydrogen --effort high/);
  const fixed = agyArgs({ ...FOLDERS, model: 'gemini-4-hydrogen-low', effort: 'high' }).join(' ');
  assert.match(fixed, /--model gemini-4-hydrogen-low/);
  assert.doesNotMatch(fixed, /--effort/);
});
