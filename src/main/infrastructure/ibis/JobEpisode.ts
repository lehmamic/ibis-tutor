import { randomBytes } from 'node:crypto';

import type { IJobEpisode } from '../../application/abstractions/IIbisSessions.ts';
import { newId } from '../system/ids.ts';

// Why an episode for a job: the job's Claude call reaches the library tools with a token that lives only during it.
export class JobEpisode implements IJobEpisode {
  readonly kind = 'job' as const;
  readonly id = newId('call');
  readonly token = randomBytes(24).toString('hex');
  readonly kidId: string;
  readonly jobId: string;
  readonly #draws = new Map<string, number>();

  constructor(kidId: string, jobId: string) {
    this.kidId = kidId;
    this.jobId = jobId;
  }

  drawn(template: string): number {
    const count = (this.#draws.get(template) ?? 0) + 1;
    this.#draws.set(template, count);
    return count;
  }
}
