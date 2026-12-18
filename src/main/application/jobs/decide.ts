import { KidError } from '../../domain/KidError.ts';
import { KID_NOT_FOUND } from '../../domain/kids/messages.ts';
import type { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import { sameTopic } from '../../domain/topics/scope.ts';
import { canonical, DEFAULT_TOPIC } from '../../domain/topics/Topic.ts';
import { SUBJECT_PALETTE } from '../subjects/palette.ts';
import { leaveTopic } from '../topics/leaveTopic.ts';
import type { JobDeps } from './JobDeps.ts';

export const NEEDS_SUBJECT = 'Dieses Material braucht ein Fach: Gib ihm einen Namen.';

export type Decision = { newSubject?: { name: string; color: string }; kidMayOpen?: boolean; auto?: boolean };

// Why the address goes on the list: the parents said no to this page, so no later search may bring it again.
async function decideFind(deps: JobDeps, kidId: string, job: MaterialJob<Job>, approve: boolean, kidMayOpen: boolean) {
  const find = job.state.find;
  if (job.kind !== 'source' || !find) return;
  const notes = await deps.sources.load(kidId);
  if (!approve) return notes.reject(find.url);
  job.allowKid(kidMayOpen);
  if (job.state.materialId) notes.setPurpose(job.state.materialId, find.useFor);
}

export async function decideJob(
  deps: JobDeps,
  kidId: string,
  jobId: string,
  approve: boolean,
  decision: Decision = {},
): Promise<boolean> {
  const { newSubject } = decision;
  if (!(await deps.kids.exists(kidId))) throw new KidError(KID_NOT_FOUND);
  const job = await deps.jobs.load(kidId, jobId);
  if (!job?.isWaiting) return false;
  if (job.kind === 'lesson') return decideLesson(deps, kidId, job, approve, decision.auto ?? false);
  if (job.kind === 'reference') return decideReference(deps, kidId, job, approve, decision.auto ?? false);
  const library = await deps.library.load(kidId);
  if (job.kind === 'representation') return decideRevision(deps, kidId, job, approve);
  const book = await deps.topics.load(kidId);
  await decideFind(deps, kidId, job, approve, decision.kidMayOpen ?? false);
  if (!approve) {
    job.reject();
    library.decide(job.state.id, false);
    await deps.jobs.save(job);
    await leaveTopic(deps, book, () => deps.goals.load(kidId), job.state.topicId);
    return true;
  }
  if (!job.state.subjectId) {
    if (!newSubject?.name) throw new KidError(NEEDS_SUBJECT);
    const subject = (await deps.subjects.load(kidId)).findOrMake(newSubject, true, SUBJECT_PALETTE);
    job.giveSubject(subject.id, subject.name);
  }
  const found = book.canonical(job.state.topicId);
  if (found && found.subject === job.state.subjectId) {
    book.reopen(found.id);
    job.settleTopic(found.id);
  } else {
    const made = book.findOrAdd(job.state.subjectId, job.state.suggestedTopic || DEFAULT_TOPIC, 'material', {
      id: deps.ids.newId('tp'),
      created: deps.clock.now(),
    });
    job.settleTopic(made.id);
  }
  book.addObjectives(job.state.topicId, job.state.result?.goals ?? []);
  job.approve(deps.mode.isAdults() ? 'learner' : 'parents');
  const subjects = await deps.subjects.load(kidId);
  subjects.learnLanguages(job.state.subjectId, job.state.result?.languages ?? []);
  const content = await deps.content.load(kidId);
  // Why: the subject counts the material once, not again after a half saved approval that brought all of it.
  if (job.state.result && !content.holdsJob(job.state)) subjects.materialArrived(job.state.subjectId);
  const mainLanguage = subjects.byId(job.state.subjectId)?.languages?.[0]?.tag;
  content.addFromJob(job.state, (prefix) => deps.ids.newId(prefix), mainLanguage);
  const approved = library.decide(job.state.id, true);
  job.templatesApproved(
    approved.map(({ id, version }) => ({ id, version })),
    0,
  );
  if (job.state.result) {
    const goal = job.state.goalId ? (await deps.goals.read(kidId)).goal(job.state.goalId) : undefined;
    const topic = book.canonical(job.state.topicId);
    const topics = book.list();
    if (goal?.isActive && goal.topicIds.length && topic && !goal.topicIds.some((id) => sameTopic(topics, id, topic.id)))
      job.notForGoal(goal.id, topic);
  }
  await deps.jobs.save(job);
  return true;
}

// Why the reported task first: the kid saw that one, and its values may change with the new version.
async function decideRevision(deps: JobDeps, kidId: string, job: MaterialJob<Job>, approve: boolean): Promise<boolean> {
  const library = await deps.library.load(kidId);
  const approved = library.decide(job.state.id, approve);
  if (!approve) job.reject();
  else {
    job.approve(deps.mode.isAdults() ? 'learner' : 'parents');
    const content = await deps.content.load(kidId);
    const reported = job.state.revision;
    const values = job.state.result?.revised?.values;
    const upgraded = approved.reduce(
      (sum, version) =>
        sum +
        content.upgradeTemplate(
          version,
          reported ? { taskId: reported.taskId, ...(values ? { values } : {}) } : undefined,
        ),
      0,
    );
    job.templatesApproved(
      approved.map(({ id, version }) => ({ id, version })),
      upgraded,
    );
  }
  await deps.jobs.save(job);
  return true;
}

const approverOf = (deps: JobDeps, auto: boolean) => (!auto ? 'parents' : deps.mode.isAdults() ? 'learner' : 'app');

// Why «app» in the kids mode: the parents chose «Direkt zeigen», so the lesson waits in their inbox «zur Kenntnis».
async function decideLesson(
  deps: JobDeps,
  kidId: string,
  job: MaterialJob<Job>,
  approve: boolean,
  auto: boolean,
): Promise<boolean> {
  const lesson = job.state.lesson;
  if (!approve || !lesson?.draft) {
    job.reject();
    await deps.jobs.save(job);
    return true;
  }
  const topicId = (await deps.topics.read(kidId)).canonical(job.state.topicId)?.id ?? job.state.topicId ?? '';
  const by = approverOf(deps, auto);
  const made = (await deps.lessons.load(kidId)).add({
    ...lesson.draft,
    id: deps.ids.newId('ls'),
    subject: job.state.subjectId,
    topicId,
    objective: lesson.request.objective,
    ...(lesson.request.focus ? { focus: lesson.request.focus } : {}),
    jobId: job.state.id,
    created: deps.clock.now(),
    by,
  });
  job.approve(by === 'parents' ? 'parents' : 'learner');
  job.lessonApproved(made.id, by !== 'app');
  await deps.jobs.save(job);
  return true;
}

// Why the same approval as a lesson: a sheet is built the same way, only from approved sources and app blocks.
async function decideReference(
  deps: JobDeps,
  kidId: string,
  job: MaterialJob<Job>,
  approve: boolean,
  auto: boolean,
): Promise<boolean> {
  const reference = job.state.reference;
  if (!approve || !reference?.draft) {
    job.reject();
    await deps.jobs.save(job);
    return true;
  }
  const topics = (await deps.topics.read(kidId)).list();
  const topicId = canonical(topics, job.state.topicId)?.id ?? job.state.topicId ?? '';
  const by = approverOf(deps, auto);
  const made = (await deps.references.load(kidId)).addVersion(
    {
      id: deps.ids.newId('rf'),
      subject: job.state.subjectId,
      topicId,
      draft: reference.draft,
      jobId: job.state.id,
      created: deps.clock.now(),
      by,
      lessonIds: reference.lessonIds,
      restart: reference.restart ?? false,
    },
    (id) => sameTopic(topics, id, topicId),
  );
  if (!made) {
    job.reject();
    await deps.jobs.save(job);
    return true;
  }
  job.approve(by === 'parents' ? 'parents' : 'learner');
  job.referenceApproved(made.id, by !== 'app');
  await deps.jobs.save(job);
  return true;
}
