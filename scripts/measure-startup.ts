import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const TARGET_RENDERED_MS = 1000;
const TARGET_DATA_MS = 2000;
const COLUMNS = ['window.created', 'window.rendered', 'renderer.firstPaint', 'renderer.dataLoaded'];

const runs = Number(process.argv[2] ?? 5);
const repo = path.resolve(import.meta.dirname, '..');
const electron = createRequire(import.meta.url)('electron') as string;
const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-measure-'));
const env = {
  ...process.env,
  IBIS_HOME: path.join(folder, 'data'),
  IBIS_CONFIG_DIR: path.join(folder, 'config'),
  IBIS_LOG_DIR: path.join(folder, 'logs'),
};

type Mark = { event: string; msSinceStart: number };
const rows: number[][] = [];
for (let run = 1; run <= runs; run++) {
  const picture = path.join(folder, `run-${run}.png`);
  spawnSync(electron, ['.'], { cwd: repo, env: { ...env, IBIS_SMOKE: picture }, stdio: 'ignore', timeout: 60_000 });
  const marks = JSON.parse(await fs.readFile(picture + '.startup.json', 'utf8')) as Mark[];
  rows.push(COLUMNS.map((event) => marks.find((m) => m.event === event)?.msSinceStart ?? NaN));
}

const pad = (text: string | number) => String(text).padStart(20);
process.stdout.write(['run'.padEnd(6), ...COLUMNS.map(pad)].join('') + '\n');
rows.forEach((row, i) =>
  process.stdout.write([`${i + 1}${i === 0 ? ' new' : ''}`.padEnd(6), ...row.map(pad)].join('') + '\n'),
);
const warm = rows.slice(1);
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const rendered = median(warm.map((row) => row[1]));
const data = median(warm.map((row) => row[3]));
process.stdout.write(`warm median: window rendered ${rendered} ms, data loaded ${data} ms\n`);
process.stdout.write(`logs: ${env.IBIS_LOG_DIR}\n`);
if (warm.length && (rendered > TARGET_RENDERED_MS || data > TARGET_DATA_MS)) {
  process.stdout.write(`over target (rendered < ${TARGET_RENDERED_MS} ms, data loaded < ${TARGET_DATA_MS} ms)\n`);
  process.exit(1);
}
