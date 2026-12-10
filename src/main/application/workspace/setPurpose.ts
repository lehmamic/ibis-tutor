import { RuleError } from '../../domain/RuleError.ts';
import { isSource } from './workspace.ts';
import type { WorkspaceDeps } from './WorkspaceDeps.ts';

export async function setPurpose(
  deps: WorkspaceDeps,
  kidId: string,
  materialId: string,
  purpose: string,
): Promise<string> {
  if (!(await isSource(deps, kidId, materialId)))
    throw new RuleError(
      'Dieses Material ist noch nicht freigegeben.',
      `Unknown source ${materialId}: only approved material (list_sources) is a source.`,
    );
  return (await deps.sources.load(kidId)).setPurpose(materialId, purpose);
}
