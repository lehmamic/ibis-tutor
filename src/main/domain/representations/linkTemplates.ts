import { cleanCropBox } from './cropBox.ts';
import { RepresentationError } from './RepresentationError.ts';
import { cleanMeta, type RepresentationLibrary } from './RepresentationLibrary.ts';
import { cleanTemplate } from './template.ts';
import type { CropBox, RepresentationSource, TemplateOrigin } from './types.ts';

export type CropRequest = { name: string; file: string; box: CropBox };

type Raw = Record<string, unknown>;

const isObject = (x: unknown): x is Raw => !!x && typeof x === 'object' && !Array.isArray(x);

export const ORIGINAL_NAME = /^[\w-]{1,80}\.png$/;

const MATERIAL_FOLDER = /^(?:\.\/)?material\//;

export const materialFileName = (file: string): string => file.replace(MATERIAL_FOLDER, '');

export const originalOf = (jobId: string, n: number): string => `${jobId}-${n}.png`;

// Why: Claude names the crop of each task as a file and a box; the app picks the file name, never Claude.
export function originalRequests(tasks: unknown[], files: readonly string[], jobId: string): CropRequest[] {
  const crops: CropRequest[] = [];
  tasks.forEach((t, n) => {
    if (!isObject(t)) return;
    const asked = t.original;
    delete t.original;
    if (!isObject(asked) || typeof asked.file !== 'string') return;
    const file = materialFileName(asked.file);
    const box = cleanCropBox(asked.box);
    if (!files.includes(file) || !box) return;
    const name = originalOf(jobId, n);
    t.original = name;
    crops.push({ name, file, box });
  });
  return crops;
}

export type LinkContext = {
  origin: Omit<TemplateOrigin, 'file'>;
  created: string;
  newId: () => string;
  crops: ReadonlyMap<string, Uint8Array>;
};

// Why in place: the tasks are still Claude's raw JSON; cleanTask checks them after the templates are linked.
export function linkTemplates(tasks: unknown[], library: RepresentationLibrary, ctx: LinkContext): void {
  const proposed = new Map<string, { source: RepresentationSource; json: string }>();
  for (const t of tasks) {
    if (!isObject(t)) continue;
    const original = typeof t.original === 'string' && ctx.crops.has(t.original) ? t.original : undefined;
    if (!original) delete t.original;
    const figure = t.representation;
    if (!isObject(figure)) continue;
    delete figure.source;
    if (isObject(figure.use)) {
      t.representation = used(figure, library);
      continue;
    }
    if (!isObject(figure.new)) continue;
    const meta = figure.new;
    delete figure.new;
    const source = proposeOnce(figure, meta, library, ctx, proposed, t, original);
    if (source) figure.source = source;
  }
}

function used(figure: Raw, library: RepresentationLibrary): Raw | null {
  const use = figure.use as Raw;
  const source = { id: String(use.id ?? ''), version: Number(use.version) };
  const template = library.approved(source);
  return template ? { template, values: figure.values, source } : null;
}

function proposeOnce(
  figure: Raw,
  meta: Raw,
  library: RepresentationLibrary,
  ctx: LinkContext,
  proposed: Map<string, { source: RepresentationSource; json: string }>,
  task: Raw,
  original: string | undefined,
): RepresentationSource | undefined {
  let template;
  try {
    template = cleanTemplate(figure.template);
  } catch (e) {
    // Why silent: a template that does not clean makes cleanTask drop the task; nothing goes into the library.
    if (e instanceof RepresentationError) return undefined;
    throw e;
  }
  const json = JSON.stringify(template);
  const known = proposed.get(template.name);
  if (known) return known.json === json ? known.source : undefined;
  const id = typeof meta.id === 'string' && library.entry(meta.id) ? meta.id : undefined;
  const file = typeof task.file === 'string' ? task.file : undefined;
  try {
    const source = library.propose(
      {
        ...(id ? { id } : {}),
        meta: cleanMeta(meta, template.name),
        template,
        origin: { ...ctx.origin, ...(file ? { file } : {}) },
        ...(original ? { original: { name: original, bytes: ctx.crops.get(original)! } } : {}),
        created: ctx.created,
      },
      ctx.newId,
    );
    proposed.set(template.name, { source, json });
    return source;
  } catch {
    // Why silent: a template with a pending version from another job stays without a library link; the task keeps
    // its own snapshot and the parents still approve it with the material.
    return undefined;
  }
}
