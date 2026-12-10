import type { Subject } from '../../domain/kids/types.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import type { IPracticeEpisode } from '../abstractions/IIbisSessions.ts';
import type { IbisDeps } from './IbisDeps.ts';
import { practiceView } from './practiceView.ts';

export const CONVERSATION_ENDED = 'This conversation has ended.';

export type RunningPractice = { episode: IPracticeEpisode; practice: Practice };

export async function runningPractice(
  deps: Pick<IbisDeps, 'ibis' | 'practices'>,
  token: string,
  kidId: string,
): Promise<RunningPractice> {
  const episode = deps.ibis.practice(token, kidId);
  if (episode.isDone) throw new Error('The session is finished.');
  const practice = await ownPractice(deps, kidId, episode);
  if (!practice) throw new Error(CONVERSATION_ENDED);
  return { episode, practice };
}

// Why the start time: a newer practice replaces the running one, and the older conversation must not change it.
export async function ownPractice(
  deps: Pick<IbisDeps, 'practices'>,
  kidId: string,
  episode: IPracticeEpisode,
): Promise<Practice | null> {
  const practice = await deps.practices.load(kidId, 'ibis');
  return practice && !practice.isDone && practice.info.startedAt === episode.startedAt ? practice : null;
}

export async function practiceSubject(
  deps: Pick<IbisDeps, 'subjects'>,
  kidId: string,
  practice: Practice,
): Promise<Subject> {
  if (!practice.info.subjectId) throw new Error('No subject yet. Call choose_subject first.');
  const subject = (await deps.subjects.read(kidId)).byId(practice.info.subjectId);
  if (!subject) throw new Error('The subject does not exist any more.');
  return subject;
}

export async function showPractice(
  deps: Pick<IbisDeps, 'subjects'>,
  kidId: string,
  { episode, practice }: RunningPractice,
): Promise<void> {
  const subject = (await deps.subjects.read(kidId)).byId(practice.info.subjectId ?? undefined);
  episode.show(practiceView(practice, subject));
}
