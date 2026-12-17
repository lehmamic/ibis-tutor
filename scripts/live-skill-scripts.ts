import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-live-scripts-'));
process.env.IBIS_HOME = home;
process.env.IBIS_CLAUDE_LOG = path.join(home, 'claude.log');
const repo = path.resolve(import.meta.dirname, '..');
const { kidFolder } = await import(repo + '/src/main/infrastructure/persistence/storage.ts');
const { installSkillStore, skillScriptsRoot } = await import(repo + '/src/main/infrastructure/agents/skillStore.ts');
const { ClaudeAgent } = await import(repo + '/src/main/infrastructure/agents/claude/ClaudeAgent.ts');
const { AgentWork } = await import(repo + '/src/main/infrastructure/jobs/AgentWork.ts');
const { IbisServer } = await import(repo + '/src/main/infrastructure/ibis/IbisServer.ts');
const { JobEpisode } = await import(repo + '/src/main/infrastructure/ibis/JobEpisode.ts');
const { SandboxSkillScripts } = await import(repo + '/src/main/infrastructure/skills/SandboxSkillScripts.ts');
const { consoleLogger } = await import(repo + '/src/main/infrastructure/system/ConsoleLogger.ts');
const { createMediator, register } = await import(repo + '/src/main/application/behaviors/createMediator.ts');
const { RunSkillScriptQuery, RunSkillScriptQueryHandler } = await import(
  repo + '/src/main/application/skills/queries/RunSkillScript.ts'
);
const { registerSkillTools } = await import(repo + '/src/main/presentation/mcp/skillTools.ts');
const { diagnosisOrder } = await import(repo + '/src/main/application/worksheets/queries/GetSheetDiagnosisPrompt.ts');
import type { AppToolName } from '../src/main/application/abstractions/IAgent.ts';

const VENV =
  process.env.IBIS_LIVE_VENV ?? path.join(os.homedir(), 'Library', 'Application Support', 'Ibis Tutor', 'python');
const KID = 'kim-live';
const MODEL = process.env.IBIS_LIVE_MODEL ?? 'sonnet';
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...a);
const failures: string[] = [];
const check = (ok: boolean, what: string, detail = '') => {
  log((ok ? '✔ ' : '✖ ') + what, detail.slice(0, 300));
  if (!ok) failures.push(what);
};

let base: string;
try {
  base = execFileSync(path.join(VENV, 'bin', 'python3'), ['-c', 'import sys; print(sys.base_prefix)'], {
    encoding: 'utf8',
  }).trim();
} catch {
  console.log(`needs the app's Python at ${VENV} (set it up in the app, or set IBIS_LIVE_VENV)`);
  process.exit(1);
}

await installSkillStore(repo, home, VENV);
await fs.mkdir(kidFolder(KID), { recursive: true });
const scripts = new SandboxSkillScripts({
  python: () => ({ venv: VENV, readable: [VENV, base] }),
  skillsRoot: skillScriptsRoot,
});
check(scripts.available(), 'the scripts are available with the app Python and the installed skill store');

const mediator = createMediator([register(RunSkillScriptQuery, new RunSkillScriptQueryHandler({ scripts }))], []);
const server = new IbisServer((mcp, session) => registerSkillTools(mcp, session, mediator));
await server.start();
const tools = {
  openJob: async (kidId: string, jobId: string, list: readonly AppToolName[] = []) => {
    const episode = new JobEpisode(kidId, jobId);
    server.add(episode);
    return { appTools: { ...server.appTools(episode), tools: list }, close: () => server.remove(episode) };
  },
};
const agent = new ClaudeAgent({ call: () => ({ model: MODEL }), skillScripts: () => scripts.available() });
const listener = { signal: new AbortController().signal, record: async () => {} };

const toolUses = async (): Promise<string[]> => {
  const text = await fs.readFile(process.env.IBIS_CLAUDE_LOG!, 'utf8').catch(() => '');
  return [...text.matchAll(/"type":"tool_use","id":"[^"]+","name":"([^"]+)"/g)].map((m) => m[1]);
};

log('— 1. a job checks an identity with math_verify.py through the app tool');
const job = await tools.openJob(KID, 'live-1');
const answer = await agent.ask({
  kind: 'test',
  instructions:
    'You check maths. Use the skill ibis:solve-math-rigorously and run its script math_verify.py once to check whether (x+1)^2 equals x^2+2*x+1. Then answer only with JSON {"verified": true|false, "status": "<the status line of the script>"}.',
  prompt: 'Check it.',
  folder: kidFolder(KID),
  access: { skills: true, skillScripts: true, appTools: job.appTools },
  timeLimitMs: 240_000,
});
job.close();
check(
  answer.ok && /PASS/.test(answer.text),
  'the script result reaches the answer',
  answer.ok ? answer.text : answer.error,
);
const first = await toolUses();
check(first.includes('mcp__ibis__run_skill_script'), 'the agent used run_skill_script', first.join(', '));
check(!first.includes('Bash'), 'the agent used no Bash', first.join(', '));

log('— 2. a sheet diagnosis runs with the scripts in an episode of its own');
const work = new AgentWork({ agent, logger: consoleLogger, tools });
const diagnosis = await work
  .diagnoseSheet(
    KID,
    { order: diagnosisOrder, sheetId: 'ws-live', tasks: [{ n: 1, question: '42 - 17', solution: '25', read: '35' }] },
    listener,
  )
  .catch((e: unknown) => ({ error: (e as Error).message }));
check(!('error' in diagnosis), 'the diagnosis answers with JSON', JSON.stringify(diagnosis));
const all = await toolUses();
check(!all.includes('Bash'), 'no call used Bash', all.join(', '));
log('tools used in the diagnosis:', all.slice(first.length).join(', ') || 'none');

server.stop();
log(failures.length ? `✖ ${failures.length} failed: ${failures.join('; ')}` : '✔ all passed', `(log: ${home})`);
process.exit(failures.length ? 1 : 0);
