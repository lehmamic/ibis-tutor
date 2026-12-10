import { materialView } from '../../domain/material/MaterialEntry.ts';
import type { MaterialEntry } from '../../domain/material/types.ts';
import type { MaterialDeps } from './MaterialDeps.ts';

export async function materialEntries(
  deps: Pick<MaterialDeps, 'materials' | 'runner'>,
  kidId: string,
): Promise<MaterialEntry[]> {
  const [files, jobs] = await Promise.all([deps.materials.list(kidId), deps.runner.inbox(kidId)]);
  return files.map((e) =>
    materialView(
      e,
      jobs.find((j) => j.id === e.jobId),
    ),
  );
}
