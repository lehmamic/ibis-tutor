import { execFileSync } from 'node:child_process';
import { mkdirSync, rmdirSync, rmSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '..');
const { installSkillStore, AGENT_SKILLS, CLAUDE_SKILLS } = await import(
  repo + '/src/main/infrastructure/agents/skillStore.ts'
);
const { commonArgs } = await import(repo + '/src/main/infrastructure/agents/claude/claudeArgs.ts');

type Init = { type: string; subtype?: string; skills?: string[] };
type Block = { type: string; name?: string; input?: { skill?: string }; is_error?: boolean };
type Line = { type: string; message?: { content?: Block[] | string }; permission_denials?: unknown[] };

const fail = (what: string): never => {
  console.error('✖ ' + what);
  process.exit(1);
};

// Why in the user folder like the real data folder: Claude Code's sandbox does not let a script start from the temp folder.
const root = path.join(os.homedir(), '.ibis-live');
mkdirSync(root, { recursive: true });
const home = await fs.mkdtemp(path.join(root, 'skills-'));
process.on('exit', () => {
  rmSync(home, { recursive: true, force: true });
  try {
    rmdirSync(root);
  } catch {
    // Why silent: another live run still uses the folder.
  }
});
const folder = path.join(home, 'kids', 'kim-live');
await fs.mkdir(folder, { recursive: true });
const venv = path.join(os.homedir(), 'Library', 'Application Support', 'Ibis Tutor', 'python');
const { target } = await installSkillStore(repo, home, venv);
const ibisSkills = (await fs.readdir(path.join(target, AGENT_SKILLS))).sort();

// Why a probe in the user's own skill folder: it shows that a skill of the computer never reaches an Ibis run.
const probeName = `ibis-user-probe-${process.pid}`;
const probe = path.join(os.homedir(), '.claude', 'skills', probeName);
await fs.mkdir(probe, { recursive: true });
await fs.writeFile(
  path.join(probe, 'SKILL.md'),
  `---\nname: ${probeName}\ndescription: A probe of the live test; never load it.\n---\n\nSay PROBE.\n`,
);

const runClaude = (prompt: string, args: string[]): Line[] =>
  execFileSync('claude', ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--max-turns', '6', ...args], {
    cwd: folder,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 240_000,
  })
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Line);

let lines: Line[];
try {
  const args = commonArgs(['Skill'], ['Skill'], folder, 'You check which skills you have.', null);
  lines = runClaude('Load the skill companion with the Skill tool, then answer only: done', args);
} finally {
  await fs.rm(probe, { recursive: true, force: true });
}

const init = lines.find((line) => line.type === 'system' && (line as Init).subtype === 'init') as Init | undefined;
const listed = init?.skills ?? fail('no init message with a skill list');
const missing = ibisSkills.filter((name) => !listed.includes(name));
if (missing.length) fail('Ibis skills missing: ' + missing.join(', '));
if (listed.includes(probeName)) fail('the user skill reached the Ibis run');
if (listed.some((name) => name.startsWith('ibis:'))) fail('a skill still has the plugin prefix');

const blocks = lines.flatMap((line) => (Array.isArray(line.message?.content) ? line.message.content : []));
const loaded = blocks.some((b) => b.type === 'tool_use' && b.name === 'Skill' && b.input?.skill === 'companion');
if (!loaded) fail('Claude did not load the skill companion');
if (blocks.some((b) => b.type === 'tool_result' && b.is_error)) fail('a tool call failed');

const base = execFileSync(path.join(venv, 'bin', 'python3'), ['-c', 'import sys; print(sys.base_prefix)'], {
  encoding: 'utf8',
}).trim();
const shellArgs = commonArgs(['Skill'], ['Skill'], folder, 'You check the maths scripts.', {
  venv,
  readable: [venv, base],
});
// Why both spellings: Claude Code shows the skill under the link .claude/skills, the real folder is .agents/skills.
const script = (skills: string) => {
  const dir = path.join(target, skills, 'solve-math-rigorously');
  return `"${path.join(dir, '.venv', 'bin', 'python3')}" "${path.join(dir, 'scripts')}/math_verify.py" --help`;
};
const commands = [script(CLAUDE_SKILLS), script(AGENT_SKILLS)];
const maths = runClaude(
  'Run these two commands with Bash, one call each, written exactly as here, then answer only: done\n' +
    commands.join('\n'),
  shellArgs,
);
const mathBlocks = maths.flatMap((line) => (Array.isArray(line.message?.content) ? line.message.content : []));
const ran = mathBlocks.filter((b) => b.type === 'tool_use' && b.name === 'Bash').length;
const denials = maths.flatMap((line) => (line.type === 'result' ? (line.permission_denials ?? []) : []));
if (denials.length) fail('a maths script was refused: ' + JSON.stringify(denials));
if (ran < commands.length) fail(`Claude ran ${ran} of ${commands.length} maths scripts`);
const outputs = JSON.stringify(mathBlocks.filter((b) => b.type === 'tool_result'));
if ((outputs.match(/usage: math_verify/g) ?? []).length < commands.length)
  fail('a maths script printed no help: ' + outputs.slice(0, 3000));

console.log('✔ all ' + ibisSkills.length + ' Ibis skills listed, the user probe absent, companion loaded');
console.log('✔ a maths script ran through the link Claude shows and through the real folder');
console.log('  other skills (bundled with Claude Code): ' + listed.filter((n) => !ibisSkills.includes(n)).join(', '));
