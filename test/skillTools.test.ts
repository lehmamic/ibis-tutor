import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { Mediator } from '../src/main/application/abstractions/Mediator.ts';
import { LIBRARY_SECTION, REVISION_SECTION } from '../src/main/application/content/orderRules.ts';
import { materialOrder } from '../src/main/application/jobs/queries/GetMaterialPrompt.ts';
import { revisionOrder } from '../src/main/application/jobs/queries/GetRevisionPrompt.ts';
import { claudeWording } from '../src/main/infrastructure/agents/claude/claudeWording.ts';
import { JOB_TOOLS } from '../src/main/infrastructure/ibis/IbisSessions.ts';
import { registerJobTools } from '../src/main/presentation/mcp/jobTools.ts';
import { registerPracticeTools } from '../src/main/presentation/mcp/practiceTools.ts';
import { registerTalkTools } from '../src/main/presentation/mcp/talkTools.ts';
import type { ToolSession } from '../src/main/presentation/mcp/toolMaker.ts';

const skillsDir = path.resolve(import.meta.dirname, '../claude-plugin/skills');

type Register = (server: McpServer, session: ToolSession, ibis: Mediator) => void;

function toolNames(register: Register, kind: ToolSession['kind']): Set<string> {
  const names = new Set<string>();
  const server = { registerTool: (name: string) => names.add(name) } as unknown as McpServer;
  register(server, { kind, kidId: 'kim', token: 'token' }, {} as Mediator);
  return names;
}

const talkTools = toolNames(registerTalkTools, 'talk');
const practiceTools = toolNames(registerPracticeTools, 'practice');
const jobTools = toolNames(registerJobTools, 'job');
const allTools = new Set([...talkTools, ...practiceTools, ...jobTools]);

const toolsBySkill: Record<string, Set<string>> = {
  companion: talkTools,
  'practice-session': practiceTools,
};

async function readSkill(name: string): Promise<string> {
  return fs.readFile(path.join(skillsDir, name, 'SKILL.md'), 'utf8');
}

function namedTools(text: string): string[] {
  return [...new Set([...text.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map((match) => match[1]))];
}

test('every tool a skill names exists in the session kind that loads the skill', async () => {
  const skills = (await fs.readdir(skillsDir, { withFileTypes: true })).filter((entry) => entry.isDirectory());
  assert.ok(skills.length > 0);
  for (const skill of skills) {
    const available = toolsBySkill[skill.name] ?? allTools;
    const missing = namedTools(await readSkill(skill.name)).filter((name) => !available.has(name));
    assert.deepEqual(missing, [], `${skill.name} names tools that do not exist there`);
  }
});

test('companion and practice-session load teach first, then teach-in-ibis', async () => {
  for (const name of ['companion', 'practice-session']) {
    const text = await readSkill(name);
    const teach = text.indexOf('`ibis:teach`');
    const teachInIbis = text.indexOf('`ibis:teach-in-ibis`');
    assert.ok(teach >= 0 && teachInIbis > teach, name);
  }
});

test('teach-in-ibis maps the files of teach to tools and wins over teach', async () => {
  const text = await readSkill('teach-in-ibis');
  assert.match(text, /This skill tells you where things live in Ibis\. When they disagree, this skill wins\./);
  for (const name of [
    'get_workspace',
    'propose_mission',
    'list_sources',
    'annotate_source',
    'note_gap',
    'add_learning_record',
  ])
    assert.ok(namedTools(text).includes(name), name);
});

test('practice-session no longer forbids what teach writes', async () => {
  assert.doesNotMatch(await readSkill('practice-session'), /Do \*\*not\*\* write lessons|Do not write lessons/);
});

test('the sections and answer fields the job prompts name exist in the skills', async () => {
  const representations = await readSkill('representations');
  const material = await readSkill('material');
  const LIBRARY_RULE = materialOrder({ id: 'job-1' } as never, { subjects: [], topics: [], goals: [] }).instructions(
    claudeWording,
    true,
  );
  const REVISION_INSTRUCTIONS = revisionOrder.instructions(claudeWording);
  assert.ok(LIBRARY_RULE.includes(LIBRARY_SECTION) && REVISION_INSTRUCTIONS.includes(REVISION_SECTION));
  for (const section of [LIBRARY_SECTION, REVISION_SECTION])
    assert.ok(representations.includes(`## ${section}`), `ibis:representations has no section "${section}"`);
  for (const field of ['"use": { "id"', '"new": { "description"', '"original": { "file"', '"box"'])
    for (const [name, text] of [
      ['representations', representations],
      ['material', material],
    ])
      assert.ok(text.includes(field), `${name} does not show the answer field ${field}`);
  for (const key of ['"template"', '"values"', '"description"', '"keywords"', '"summary"'])
    assert.ok(representations.includes(key) && REVISION_INSTRUCTIONS.includes(key), key);
  for (const tool of JOB_TOOLS) assert.ok(namedTools(representations).includes(tool), tool);
});
