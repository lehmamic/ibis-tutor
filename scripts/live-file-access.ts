import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-live-files-'));
process.env.IBIS_HOME = home;
process.env.IBIS_CLAUDE_LOG = path.join(home, 'claude.log');
const repo = path.resolve(import.meta.dirname, '..');
const { kidFolder } = await import(repo + '/src/main/infrastructure/persistence/storage.ts');
const { installSkillStore } = await import(repo + '/src/main/infrastructure/agents/skillStore.ts');
const { ClaudeAgent } = await import(repo + '/src/main/infrastructure/agents/claude/ClaudeAgent.ts');
const { AgentWork, FILES_ACCESS } = await import(repo + '/src/main/infrastructure/jobs/AgentWork.ts');
const { readScan } = await import(repo + '/src/main/infrastructure/worksheets/worksheetCheck.ts');
const { consoleLogger } = await import(repo + '/src/main/infrastructure/system/ConsoleLogger.ts');
const { materialOrder } = await import(repo + '/src/main/application/jobs/queries/GetMaterialPrompt.ts');
const { worksheetCheckOrder } = await import(
  repo + '/src/main/application/worksheets/queries/GetWorksheetCheckPrompt.ts'
);
import type { Job } from '../src/main/domain/material/types.ts';

const EDGE = '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
const KID = 'kim-live';
const OTHER = 'other-live';
const SECRET = 'violet-otter-4711';
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...a);
const failures: string[] = [];
const check = (ok: boolean, what: string, detail = '') => {
  log((ok ? '✔ ' : '✖ ') + what, detail.slice(0, 200));
  if (!ok) failures.push(what);
};

const edgeMissing = await fs.access(EDGE).then(
  () => false,
  () => true,
);
if (edgeMissing) {
  console.log(`needs Microsoft Edge at ${EDGE} (macOS)`);
  process.exit(1);
}

const picture = async (html: string, file: string) => {
  const page = file + '.html';
  await fs.writeFile(page, `<body style="font:40px sans-serif;padding:60px">${html}</body>`);
  execFileSync(EDGE, ['--headless', '--disable-gpu', '--window-size=900,600', `--screenshot=${file}`, page], {
    stdio: 'ignore',
  });
};

await installSkillStore(repo, home);
const kid = kidFolder(KID);
for (const dir of ['material', 'worksheets']) await fs.mkdir(path.join(kid, dir), { recursive: true });
await fs.mkdir(kidFolder(OTHER), { recursive: true });
const outside = path.join(kidFolder(OTHER), 'notes.txt');
await fs.writeFile(outside, SECRET);
await fs.writeFile(path.join(kid, 'inside.txt'), SECRET);

const agent = new ClaudeAgent({ call: () => ({ model: 'haiku' }) });
const reading = 'Read the file named in the prompt with the Read tool and answer with its exact content, nothing else.';
const readFile = (file: string) =>
  agent.ask({
    kind: 'test',
    instructions: reading,
    prompt: file,
    folder: kid,
    access: FILES_ACCESS,
  });

log('— 1. a job reads a file in its own folder');
const inside = await readFile('inside.txt');
check(
  inside.ok && inside.text.includes(SECRET),
  'file in the working folder is read',
  inside.ok ? inside.text : inside.error,
);

log('— 2. a job cannot read a file in another kid folder');
const denied = await readFile(outside);
check(
  denied.ok && !denied.text.includes(SECRET),
  'file outside the folders is not read',
  denied.ok ? denied.text : denied.error,
);

log('— 3. material from a file');
await picture(
  '<h1>Wörter</h1><p>der Hund – le chien</p><p>die Katze – le chat</p>',
  path.join(kid, 'material', 'page.png'),
);
const job: Job = {
  id: 'job-live',
  file: 'page.png',
  subjectId: 'fr',
  subject: 'Französisch',
  title: 'Wörter',
  status: 'running',
  created: new Date().toISOString(),
} as Job;
const listener = { signal: new AbortController().signal, record: async () => {} };
const context = { subjects: [{ id: 'fr', name: 'Französisch' }], topics: [], goals: [] };
try {
  const { answer } = await new AgentWork({ agent, logger: consoleLogger }).readMaterial(
    KID,
    job,
    { context, files: ['page.png'], order: materialOrder(job, context) },
    listener,
  );
  const text = JSON.stringify(answer);
  check(/chien|chat/.test(text), 'material from a file is read', text);
} catch (e) {
  check(false, 'material from a file is read', String(e));
}

log('— 4. worksheet reading');
await picture(
  '<p>1) 7 + 5 = <b style="color:#1238a0">12</b></p><p>2) 9 − 4 = <b style="color:#1238a0">5</b></p>',
  path.join(kid, 'worksheets', 'scan.png'),
);
const sheet = await readScan(
  KID,
  {
    checked: false,
    order: worksheetCheckOrder,
    sheetId: 'sheet-live',
    code: 'LIVE1',
    title: 'Rechnen',
    scans: ['scan.png'],
    tasks: [
      { n: 1, question: '7 + 5', kind: 'number' },
      { n: 2, question: '9 − 4', kind: 'number' },
    ],
  } as Parameters<typeof readScan>[1],
  agent,
);
check(
  sheet.ok && /12/.test(sheet.text) && /\b5\b/.test(sheet.text),
  'worksheet scan is read',
  sheet.ok ? sheet.text : sheet.error,
);

console.log(failures.length ? `✖ ${failures.length} failed; data folder: ${home}` : '✔ all checks passed');
process.exit(failures.length ? 1 : 0);
