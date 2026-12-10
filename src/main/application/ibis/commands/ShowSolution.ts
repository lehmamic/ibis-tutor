import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { clip } from '../clip.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { runningPractice, showPractice } from '../runningPractice.ts';

export const showSolutionArgs = { note: z.string().optional() };

const schema = z.object({ kidId, token, args: z.object(showSolutionArgs) });
type Input = z.output<typeof schema>;

export const ShowSolutionCommand = defineCommand<string>()('ShowSolution', schema);

export class ShowSolutionCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const running = await runningPractice(this.deps, token, kidId);
    const run = running.practice.reveal();
    await showPractice(this.deps, kidId, running);
    const note = clip(args.note, 300);
    if (note) running.episode.say(note);
    return (
      'The solution is on the screen: ' +
      run.task.solutions[0] +
      (running.practice.waitsForKid ? '. It stays there until the kid presses «Weiter».' : '')
    );
  }
}
