import { z } from 'zod';

import { languageTag } from '../../../domain/languages/languageTag.ts';
import { givesAway } from '../../../domain/practice/givesAway.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, strictTag, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { ibisMode } from '../practiceView.ts';
import { peekRunningPractice } from '../runningPractice.ts';

const SPEECH_LENGTH = 200;

export const NO_SPEAKING_IN_TEST = 'A practice test gets no help: nothing is read aloud now.';
export const SPEAKS_THE_SOLUTION =
  'This contains the solution of a task that is open or waits. Speak it only once that task is over, or use other words.';

export const speakArgs = { text: requiredText(SPEECH_LENGTH), lang: strictTag };

const schema = z.object({ kidId, token, args: z.object(speakArgs) });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: speaking changes nothing in the kid's data.
export const SpeakCommand = defineCommand<string>()('Speak', schema, { unitOfWork: false });

export class SpeakCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<IbisDeps, 'ibis' | 'practices'>;

  constructor(deps: Pick<IbisDeps, 'ibis' | 'practices'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const { episode, practice } = await peekRunningPractice(this.deps, token, kidId);
    if (ibisMode(practice) === 'test') throw new Error(NO_SPEAKING_IN_TEST);
    const shownOrHeld = [practice.current, practice.held].filter((run) => run !== null);
    if (shownOrHeld.some((run) => !practice.isOver(run) && givesAway(args.text, run.task)))
      throw new Error(SPEAKS_THE_SOLUTION);
    episode.speak({ lang: languageTag(args.lang)!, lines: [{ text: args.text }] });
    return 'Read aloud to the kid.';
  }
}
