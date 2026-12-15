import { z } from 'zod';

import { cleanFinds, MAX_FINDS } from '../../../domain/material/cleanFinds.ts';
import { MaterialEntry } from '../../../domain/material/MaterialEntry.ts';
import { MaterialJob } from '../../../domain/material/MaterialJob.ts';
import type { Job, MaterialFile, WebFind } from '../../../domain/material/types.ts';
import { addressKey } from '../../../domain/material/webAddress.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { JOB_ID } from '../../jobs/jobSchemas.ts';
import { kidId } from '../../schemas.ts';
import { addressesToAvoid } from '../avoid.ts';
import type { SourceDeps } from '../SourceDeps.ts';

const schema = z.object({ kidId, jobId: JOB_ID, answer: z.record(z.string(), z.unknown()) });
type Input = z.output<typeof schema>;

export const RecordSourceFindsCommand = defineCommand<string[] | null>()('RecordSourceFinds', schema, {
  contentLock: () => true,
});

type Deps = Pick<SourceDeps, 'jobs' | 'materials' | 'sources' | 'topics' | 'clock' | 'ids'>;

export class RecordSourceFindsCommandHandler implements RequestHandler<Input, string[] | null> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId, answer }: Input): Promise<string[] | null> {
    const search = await this.deps.jobs.load(kidId, jobId);
    if (!search?.isRunning || search.kind !== 'source-search') return null;
    const given = search.state.search?.url;
    // Why no addresses to avoid for a link of the parents: they chose this page again on purpose.
    const avoid = given ? [] : await addressesToAvoid(this.deps, kidId);
    const cleaned = cleanFinds(answer, avoid, given ? Number.POSITIVE_INFINITY : MAX_FINDS);
    const finds = given ? cleaned.filter((f) => addressKey(f.url) === addressKey(given)).slice(0, 1) : cleaned;
    const now = this.deps.clock.now();
    const place = (await this.deps.topics.read(kidId)).canonical(search.state.topicId)?.name ?? search.state.subject;
    const ids = finds.map((find) => this.#add(kidId, search.state, `Quelle zu ${place}`, find, now));
    search.found(ids.length, !!given, now);
    await this.deps.jobs.save(search);
    return ids;
  }

  #add(kidId: string, search: Job, title: string, find: WebFind, now: string): string {
    const id = this.deps.jobs.nextId();
    const materialId = this.deps.ids.newId('m');
    const job = MaterialJob.restore<Job>(kidId, {
      id,
      kind: 'source',
      materialId,
      file: '',
      subjectId: search.subjectId,
      subject: search.subject,
      ...(search.topicId ? { topicId: search.topicId } : {}),
      title,
      status: 'waiting',
      created: now,
      find,
    });
    const file: MaterialFile = { id: materialId, source: 'web', files: [], jobId: id, created: now };
    this.deps.materials.add(MaterialEntry.upload(kidId, file, job));
    return id;
  }
}
