import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-live-repr-'));
process.env.IBIS_HOME = home;
process.env.IBIS_CLAUDE_LOG = path.join(home, 'claude.log');
const repo = path.resolve(import.meta.dirname, '..');
const storage = await import(repo + '/src/main/infrastructure/persistence/storage.ts');
const { installPlugin } = await import(repo + '/src/main/infrastructure/claude/plugin.ts');
const { mediatorFor, plugInImages, jobWorker } = await import(repo + '/src/main/presentation/compositionRoot.ts');
const { inbox } = await import(repo + '/src/main/infrastructure/jobs/JsonJobRepository.ts');
const { materialPath } = await import(repo + '/src/main/infrastructure/material/FileMaterialStore.ts');
const { UploadMaterialCommand } = await import(repo + '/src/main/application/material/commands/UploadMaterial.ts');
const { resolveRepresentation } = await import(repo + '/src/main/domain/representations/resolve.ts');
const { kidScene } = await import(repo + '/src/main/domain/representations/kidScene.ts');
const { sceneSvg } = await import(repo + '/src/main/infrastructure/worksheets/sceneSvg.ts');
const { cropPixels } = await import(repo + '/src/main/domain/representations/cropBox.ts');
import type { CropBox, Scene } from '../src/main/domain/representations/types.ts';

const KID = 'kim-live';
const PAGE = /\.(jpe?g|png)$/i;
const JOB_MINUTES = 15;
const PX_PER_MM = 4;
const SHEET = { width: 210, height: 297 };
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...a);

// Why rsvg-convert and not the app's hidden window: this script checks the Claude side (prompt, MCP tools, images
// in the tool result, skill) and runs in plain Node; FigureImages is checked in the app (README, IBIS_SMOKE).
const rsvg = (svg: string, widthPx: number): Uint8Array =>
  new Uint8Array(execFileSync('rsvg-convert', ['-w', String(widthPx), '-b', 'white', '-f', 'png'], { input: svg }));

const pngSize = (png: Uint8Array): { width: number; height: number } => {
  const view = new DataView(png.buffer, png.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
};

const images = {
  draw: async (scene: Scene) => rsvg(sceneSvg(kidScene(scene, false)), Math.round(scene.size[0] * PX_PER_MM)),
  crop: async (kidId: string, file: string, box: CropBox) => {
    const png = new Uint8Array(await fs.readFile(materialPath(kidId, file)));
    const { width, height } = pngSize(png);
    const { x, y, w, h } = cropPixels(box, width, height);
    const href = 'data:image/png;base64,' + Buffer.from(png).toString('base64');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"><image width="${width}" height="${height}" xlink:href="${href}"/></svg>`;
    return rsvg(svg, w);
  },
};
plugInImages(images);

async function sample(folder: string): Promise<void> {
  const example = JSON.parse(
    await fs.readFile(
      path.join(repo, 'claude-plugin/skills/representations/references/examples/number-line.json'),
      'utf8',
    ),
  );
  const figure = sceneSvg(kidScene(resolveRepresentation(example), false))
    .replace(/^<svg /, '<svg x="15" y="80" ')
    .replace(/(width|height)="([\d.]+)mm"/g, '$1="$2"');
  const text = (y: number, size: number, s: string) =>
    `<text x="15" y="${y}" font-family="Helvetica" font-size="${size}">${s}</text>`;
  const page =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.width}mm" height="${SHEET.height}mm" viewBox="0 0 ${SHEET.width} ${SHEET.height}">` +
    `<rect width="${SHEET.width}" height="${SHEET.height}" fill="white"/>` +
    text(18, 5, 'Name: ________________   Klasse: ______') +
    text(40, 8, 'Dezimalzahlen am Zahlenstrahl') +
    text(70, 5, '3  Welche Zahl ist mit einem Pfeil markiert?') +
    figure +
    '</svg>';
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(folder, 'sample-1.png'), rsvg(page, SHEET.width * PX_PER_MM));
  log('wrote a synthetic sheet from the example', example.template.name, 'to', folder);
}

type Block = { type: string; name?: string; content?: unknown };
type Line = { message?: { content?: Block[] | string } };

async function claudeLines(): Promise<Line[]> {
  const text = await fs.readFile(process.env.IBIS_CLAUDE_LOG!, 'utf8').catch(() => '');
  return text.split('\n').flatMap((l) => {
    try {
      return [JSON.parse(l) as Line];
    } catch {
      return [];
    }
  });
}

const blocks = (lines: Line[], type: string): Block[] =>
  lines.flatMap((l) => (Array.isArray(l.message?.content) ? l.message.content.filter((c) => c.type === type) : []));

async function runPage(file: string): Promise<void> {
  const before = (await claudeLines()).length;
  await mediatorFor('kid').send(UploadMaterialCommand, {
    kidId: KID,
    files: [{ name: path.basename(file), bytes: new Uint8Array(await fs.readFile(file)).buffer }],
    context: { subjectId: 'ma' },
  });
  const deadline = Date.now() + JOB_MINUTES * 60_000;
  let job = (await inbox(KID)).at(-1);
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 3000));
    job = (await inbox(KID)).at(-1);
    if (job && job.status !== 'running' && jobWorker().busyJobs() === 0) break;
  }
  const lines = (await claudeLines()).slice(before);
  const names = blocks(lines, 'tool_use').map((c) => c.name ?? '');
  const imageResults = blocks(lines, 'tool_result').filter((r) =>
    JSON.stringify(r.content ?? '').includes('"type":"image"'),
  ).length;
  const templates = job?.result?.templates ?? [];
  const tasks = job?.result?.tasks ?? [];
  log(path.basename(file), {
    status: job?.status,
    error: job?.error,
    searched: names.filter((n) => n.endsWith('find_representations')).length,
    drawn: names.filter((n) => n.endsWith('draw_representation')).length,
    imageResults,
    newTemplates: templates.map((t) => `${t.name} v${t.version}${t.original ? ' (with crop)' : ''}`),
    tasksWithFigure: tasks.filter((t) => t.representation).length,
    tasksWithOriginal: tasks.filter((t) => t.original).length,
    tasks: tasks.length,
  });
}

const [mode, folderArg] = process.argv.slice(2);
try {
  if (!folderArg || !['sample', 'run'].includes(mode))
    throw new Error('Usage: node scripts/live-representations.ts sample|run <folder>');
  const folder = path.resolve(folderArg);
  if (mode === 'sample') await sample(folder);
  else {
    await installPlugin(repo, home);
    await storage.writeKidFile(KID, 'profile.json', {
      id: KID,
      nickname: 'Kim',
      avatar: '🦉',
      age: 11,
      grade: '5. Klasse',
      goal: '',
      maxMinutes: 30,
      freeDays: [6, 0],
      stars: 0,
      streak: 0,
      lastDay: null,
      badges: [],
      created: '2026-01-01',
    });
    await storage.writeKidFile(KID, 'subjects.json', [
      { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', stumblingBlocks: [], material: 0 },
    ]);
    const pages = (await fs.readdir(folder)).filter((f) => PAGE.test(f)).sort();
    if (!pages.length) throw new Error('No photo (.jpg, .png) in ' + folder);
    for (const page of pages) await runPage(path.join(folder, page));
    log('data folder:', home);
  }
} catch (e) {
  console.error('✖', (e as Error).message, '\n  data folder:', home);
  process.exitCode = 1;
}
process.exit();
