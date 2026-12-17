import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentAccess } from '../../../application/abstractions/IAgent.ts';
import { FILES_ACCESS, SEARCH_ACCESS, SKILLS_ACCESS } from '../../jobs/AgentWork.ts';
import { appToolsArgs, claudeTools, WEB_WITH_FILES } from './claudeArgs.ts';

const APP_TOOLS = { url: 'http://127.0.0.1:7/mcp', token: 'secret' };
const LIBRARY = { ...APP_TOOLS, tools: ['find_representations', 'draw_representation'] as const };

// Why literals: these are the tool lists every job kind had before the agent seam, so a change shows up here.
test('each job kind gets the same Claude tools as before the agent seam', () => {
  const cases: [string, AgentAccess | undefined, string[], string[], boolean][] = [
    ['avatar and setup test', undefined, [], [], false],
    ['exercises, diagnosis, material text', SKILLS_ACCESS, ['Skill'], ['Skill'], true],
    ['material files, worksheet, revision, lesson, reference', FILES_ACCESS, ['Read', 'Skill'], ['Skill'], true],
    [
      'material with the library',
      { ...FILES_ACCESS, appTools: LIBRARY },
      ['Read', 'Skill'],
      ['Skill', 'mcp__ibis__find_representations', 'mcp__ibis__draw_representation'],
      true,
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
