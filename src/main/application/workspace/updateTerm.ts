import type { TermInput } from '../../domain/workspace/Glossary.ts';
import type { GlossaryTerm } from '../../domain/workspace/types.ts';
import { vocabulary } from './workspace.ts';
import type { WorkspaceDeps } from './WorkspaceDeps.ts';

export async function updateTerm(
  deps: WorkspaceDeps,
  kidId: string,
  termId: string,
  change: TermInput,
): Promise<GlossaryTerm> {
  const glossary = await deps.glossary.load(kidId);
  const subject = glossary.list().find((t) => t.id === termId)?.subject ?? '';
  return glossary.update(termId, change, deps.clock.now(), await vocabulary(deps, kidId, subject));
}
