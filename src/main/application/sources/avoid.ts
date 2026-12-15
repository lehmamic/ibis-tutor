import type { SourceDeps } from './SourceDeps.ts';

// Why also the finds that wait or were taken: the parents should never see the same page twice.
export async function addressesToAvoid(deps: Pick<SourceDeps, 'jobs' | 'sources'>, kidId: string): Promise<string[]> {
  const [notes, jobs] = await Promise.all([deps.sources.read(kidId), deps.jobs.readAll(kidId)]);
  const finds = jobs.flatMap((j) => (j.find && j.status !== 'failed' ? [j.find.url] : []));
  return [...notes.rejected(), ...finds];
}
