// decide.ts – The one way a waiting job is approved or rejected, by the parents (DecideJob) or by itself for adults
// (ApproveJob). On approval the words and tasks go into practising, the stumbling blocks into the subject, and the
// job always gets a topic: the one Claude found, else the topic it suggested (made now when the subject has none
// with that name), else DEFAULT_TOPIC. Material without a fitting subject needs a new one (newSubject). Rejected, the
// topic it waited in may go away (leaveTopic). Returns false when there was nothing to decide. The subjects are saved
// first; the job repository writes the words and tasks and the job when the command commits, after the topic.
import { sameTopic } from '../../../shared/views/topics.ts';
import { KidError } from '../../domain/KidError.ts';
import { DEFAULT_TOPIC } from '../../domain/topics/Topic.ts';
import { SUBJECT_PALETTE } from '../subjects/palette.ts';
import { leaveTopic } from '../topics/leaveTopic.ts';
import type { JobDeps } from './JobDeps.ts';

export const NEEDS_SUBJECT = 'Dieses Material braucht ein Fach: Gib ihm einen Namen.';

export async function decideJob(
  deps: JobDeps,
  kidId: string,
  jobId: string,
  approve: boolean,
  newSubject?: { name: string; color: string },
): Promise<boolean> {
  if (!(await deps.content.kidExists(kidId))) throw new KidError('Kind nicht gefunden');
  const job = await deps.jobs.load(kidId, jobId);
  if (!job?.isWaiting) return false;
  const book = await deps.topics.load(kidId);
  if (!approve) {
    job.reject();
    await deps.jobs.save(job);
    await leaveTopic(deps.topicContent, book, () => deps.goals.load(kidId), job.state.topicId, undefined, job.state.id);
    return true;
  }
  if (!job.state.subjectId) {
    if (!newSubject?.name.trim()) throw new KidError(NEEDS_SUBJECT);
    const subject = (await deps.subjects.load(kidId)).findOrMake(newSubject, true, SUBJECT_PALETTE);
    job.giveSubject(subject.id, subject.name);
  }
  const found = book.canonical(job.state.topicId);
  if (found && found.subject === job.state.subjectId) {
    book.reopen(found.id); // new material: a closed topic is current again
    job.settleTopic(found.id);
  } else {
    const made = book.findOrAdd(job.state.subjectId, job.state.suggestedTopic || DEFAULT_TOPIC, 'material', {
      id: deps.ids.newId('tp'),
      created: deps.clock.now(),
    });
    job.settleTopic(made.id);
  }
  job.approve(deps.mode.isAdults() ? 'learner' : 'parents');
  // The subject counts the material once: not again after a half saved approval that brought all of it already.
  if (job.state.result && !(await deps.content.inPractice(kidId, job.state)))
    (await deps.subjects.load(kidId)).materialArrived(job.state.subjectId, job.state.result.stumblingBlocks);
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
