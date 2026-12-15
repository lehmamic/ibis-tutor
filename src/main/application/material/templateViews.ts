import type { Job, TemplateView } from '../../domain/material/types.ts';
import { kidScene } from '../../domain/representations/kidScene.ts';
import type { RepresentationLibrary } from '../../domain/representations/RepresentationLibrary.ts';
import { sceneOf } from '../../domain/representations/resolve.ts';
import type { ParamValues } from '../../domain/representations/types.ts';
import type { IRepresentationLibrary } from '../abstractions/IRepresentationLibrary.ts';

// Why the values of a task of the job: a template alone has no values; the parents judge it as the kid will see it.
function sampleValues(job: Readonly<Job>, id: string): ParamValues | undefined {
  const task = job.result?.tasks.find((t) => t.representation?.source?.id === id);
  return job.result?.revised?.values ?? task?.representation?.values;
}

export async function templateViews(
  files: Pick<IRepresentationLibrary, 'original'>,
  library: RepresentationLibrary,
  job: Readonly<Job>,
): Promise<TemplateView[]> {
  const views: TemplateView[] = [];
  for (const made of job.result?.templates ?? []) {
    const version = library.version(made);
    if (!version) continue;
    const values = sampleValues(job, made.id);
    const scene = values ? sceneOf({ template: version.template, values }) : null;
    const original = version.original ? await files.original(made) : null;
    views.push({
      id: made.id,
      version: made.version,
      name: made.name,
      ...(original ? { original } : {}),
      ...(scene ? { replica: kidScene(scene, true) } : {}),
    });
  }
  return views;
}
