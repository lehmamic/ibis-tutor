import { z } from 'zod';

import type { TutorAction } from '../../../../shared/contracts/inputs.ts';
import { KidError } from '../../../domain/KidError.ts';
import { ANSWER_LENGTH } from '../../../domain/practice/checkTaskAnswer.ts';
import type { IPracticeEpisode } from '../../abstractions/IIbisSessions.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { NO_PRACTICE, submitAnswer } from '../../practice/submitAnswer.ts';
import { kidId } from '../../schemas.ts';
import { answerNote, movedOnNote, staleAnswerNote, uncheckedAnswerNote } from '../answerNote.ts';
import { clip } from '../clip.ts';
import { finishIbisPractice } from '../finishIbisPractice.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { tutorAction } from '../ibisSchemas.ts';
import { ibisMode } from '../practiceView.ts';
import { ownPractice, showPractice } from '../runningPractice.ts';

const schema = z.object({ kidId, action: tutorAction });
type Input = z.output<typeof schema>;

export const ActInPracticeCommand = defineCommand<true>()('ActInPractice', schema, {
  contentLock: (input) => input.action.type === 'stop',
  profileLock: true,
  ibisNews: true,
});

export class ActInPracticeCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, action }: Input): Promise<true> {
    const episode = (await this.deps.ibis.host(kidId)).practice();
    if (!episode) throw new KidError(NO_PRACTICE);
    await this.act(kidId, episode, action);
    return true;
  }

  private async act(kidId: string, episode: IPracticeEpisode, action: TutorAction): Promise<void> {
    if (action.type === 'answer') return this.answer(kidId, episode, clip(action.text, ANSWER_LENGTH), action.shownId);
    if (action.type === 'help') return this.help(kidId, episode);
    if (action.type === 'next') return this.moveOn(kidId, episode);
    if (action.type === 'message') {
      const text = clip(action.text, 300);
      if (text) episode.ask(text);
      return;
    }
    if (episode.isDone) return;
    // Why: without Claude nobody calls finish_session, so the app saves what is there.
    if (!episode.isOpen) return finishIbisPractice(this.deps, kidId, episode, {});
    episode.tell('[app] The kid wants to stop now. Say goodbye in one sentence and call finish_session.');
  }

  private async answer(kidId: string, episode: IPracticeEpisode, text: string, shownId?: string): Promise<void> {
    if (!text) return;
    const practice = await ownPractice(this.deps, kidId, episode);
    let outcome;
    try {
      outcome = submitAnswer(practice, { text, startedAt: episode.startedAt, shownId });
    } catch (error) {
      this.deps.logger.error('practice', 'answer.check.failed', { kid: kidId }, error);
      episode.tell(uncheckedAnswerNote(text, error instanceof KidError ? error.message : undefined));
      return;
    }
    if (!outcome.counted && shownId && practice?.current?.shownId !== shownId)
      return episode.tell(staleAnswerNote(text, shownId));
    if (!outcome.counted || !practice) return;
    episode.tell(answerNote(outcome, text, ibisMode(practice)));
    // Why: the kid sees right or wrong at once, before Claude says anything.
    await showPractice(this.deps, kidId, { episode, practice });
  }

  private async moveOn(kidId: string, episode: IPracticeEpisode): Promise<void> {
    const practice = await ownPractice(this.deps, kidId, episode);
    if (!practice?.waitsForKid) return;
    const shown = practice.moveOn();
    await showPractice(this.deps, kidId, { episode, practice });
    episode.tell(movedOnNote(shown?.shownId));
  }

  private async help(kidId: string, episode: IPracticeEpisode): Promise<void> {
    const practice = await ownPractice(this.deps, kidId, episode);
    if (practice && ibisMode(practice) === 'test') return;
    const current = practice?.current;
    episode.tell(
      current && !practice.isOver(current)
        ? `[app] The kid pressed «Hilfe» on task ${current.shownId}.`
        : '[app] The kid pressed «Hilfe».',
    );
  }
}
