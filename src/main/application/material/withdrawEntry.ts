import type { MaterialEntry } from '../../domain/material/MaterialEntry.ts';
import { leaveTopic } from '../topics/leaveTopic.ts';
import type { MaterialDeps } from './MaterialDeps.ts';

export async function withdrawEntry(deps: MaterialDeps, kidId: string, entry: MaterialEntry): Promise<void> {
  (await deps.content.load(kidId)).removeMaterial(entry.file.id);
  (await deps.lessons.load(kidId)).withdrawCiting(entry.file.id);
  (await deps.references.load(kidId)).withdrawCiting(entry.file.id);
  entry.withdraw();
  if (entry.job) {
    (await deps.library.load(kidId)).decide(entry.job.state.id, false);
    await deps.jobs.save(entry.job);
  }
  const job = entry.job?.state;
  if (job) await leaveTopic(deps, await deps.topics.load(kidId), () => deps.goals.load(kidId), job.topicId);
}
