import { z } from 'zod';

import { isHomework, isOpenHomework, usableReading } from '../../../domain/material/homework.ts';
import type { HomeworkTask, Job } from '../../../domain/material/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { homeworkSince } from '../../methods/homeworkNow.ts';
import { filledText, kidId, token } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';

export type PhotoReading = {
  jobId: string;
  title: string;
  ask?: string;
  tasks: Omit<HomeworkTask, 'file'>[];
};

export const photoReadingArgs = { jobId: filledText(60) };

const schema = z.object({ kidId, token, ...photoReadingArgs });
type Input = z.output<typeof schema>;

export const GetPhotoReadingQuery = defineQuery<PhotoReading>()('GetPhotoReading', schema);

export const NO_PHOTO = 'There is no homework photo. Ask the kid to show one on the page material (open_page).';
export const STILL_READING = 'The homework photo is still being read. You will hear when it is done.';
export const NOT_USABLE = 'This homework photo was taken away or could not be read. Ask the kid for a new photo.';

const isUsable = (job: Job): boolean => job.status === 'running' || !!usableReading(job);

export class GetPhotoReadingQueryHandler implements RequestHandler<Input, PhotoReading> {
  private readonly deps: Pick<MaterialDeps, 'jobs' | 'clock'>;

  constructor(deps: Pick<MaterialDeps, 'jobs' | 'clock'>) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<PhotoReading> {
    const photos = (await this.deps.jobs.readAll(kidId)).filter(isHomework);
    const job = jobId ? photos.find((j) => j.id === jobId) : this.#newest(photos);
    if (!job) throw new Error(NO_PHOTO);
    if (job.status === 'running') throw new Error(STILL_READING);
    const reading = usableReading(job);
    const ask = job.homework?.ask;
    if (!reading) throw new Error(NOT_USABLE);
    return {
      jobId: job.id,
      title: job.title,
      ...(ask ? { ask } : {}),
      tasks: reading.tasks.map(({ file: _file, ...task }) => task),
    };
  }

  // Why a running photo wins over an older one that is read: the kid asks about the sheet it just showed.
  #newest(photos: Job[]): Job | undefined {
    const since = homeworkSince(this.deps.clock.today());
    const open = photos.filter((j) => isOpenHomework(j, since)).sort((a, b) => b.created.localeCompare(a.created));
    return open.find(isUsable) ?? open[0];
  }
}
