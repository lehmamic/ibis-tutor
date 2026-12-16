import type { FindView, Job, SourceSearch } from './types.ts';

export type Viewer = { parents: boolean };

// Why one rule for every view: before the approval the kid sees neither address nor content of a find,
// and after it the address only when the parents allowed it.
export function findFor(job: Pick<Job, 'status' | 'find'>, viewer: Viewer): FindView | undefined {
  const find = job.find;
  if (!find) return undefined;
  if (viewer.parents) return find;
  if (job.status !== 'approved') return undefined;
  if (find.kidMayOpen) return find;
  const { url: _hidden, ...withoutAddress } = find;
  return withoutAddress;
}

// Why without the draft: it holds the solutions, and the kid answers the questions in the lesson itself.
function lessonFor(job: Pick<Job, 'lesson'>, viewer: Viewer): Job['lesson'] {
  if (!job.lesson || viewer.parents) return job.lesson;
  const { draft: _solutions, ...withoutDraft } = job.lesson;
  return withoutDraft;
}

// Why without the draft: the kid sees a sheet only once it is approved, on the reference page.
function referenceFor(job: Pick<Job, 'reference'>, viewer: Viewer): Job['reference'] {
  if (!job.reference || viewer.parents) return job.reference;
  const { draft: _beforeApproval, ...withoutDraft } = job.reference;
  return withoutDraft;
}

export function jobForViewer<J extends Job>(
  job: J,
  viewer: Viewer,
): Omit<J, 'find' | 'search'> & { find?: FindView; search?: SourceSearch } {
  const { find: _find, search, ...rest } = job;
  const find = findFor(job, viewer);
  const shownSearch = search && !viewer.parents ? { gap: search.gap } : search;
  const lesson = lessonFor(job, viewer);
  const reference = referenceFor(job, viewer);
  return {
    ...rest,
    ...(lesson ? { lesson } : {}),
    ...(reference ? { reference } : {}),
    ...(shownSearch ? { search: shownSearch } : {}),
    ...(find ? { find } : {}),
  };
}
