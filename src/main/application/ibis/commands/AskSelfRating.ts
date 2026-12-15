import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, list, textOr, token } from '../../schemas.ts';
import { FORM_SHOWN, selfRatingForm } from '../forms.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const askSelfRatingArgs = {
  text: textOr(500, 'Was kannst du schon?'),
  goalId: filledText(60),
  topicIds: list(10, 60),
};

const schema = z.object({
  kidId,
  token,
  args: z.object(askSelfRatingArgs).refine((a) => !!a.goalId || a.topicIds.length > 0, 'Send a goalId or topicIds.'),
});
type Input = z.output<typeof schema>;

export const ALL_ANSWERED =
  'Every one of these topics has answers already and its self-rating fits them, so no form is shown: the answers count, not a self-rating. Compare what the kid says with get_topic_state.';

// Why no UnitOfWork: it only shows a form in the panel; nothing of the kid's data is written.
export const AskSelfRatingCommand = defineCommand<string>()('AskSelfRating', schema, { unitOfWork: false });

export class AskSelfRatingCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const talk = this.deps.ibis.talk(token, kidId);
    const { form, answered, diverging } = await selfRatingForm(this.deps, kidId, args);
    if (!form) return ALL_ANSWERED;
    if (!talk.showForm(args.text, form)) throw new Error('The kid is practising right now.');
    return [
      FORM_SHOWN,
      ...(answered.length
        ? [`Left out because they have answers already (compare with get_topic_state): ${answered.join(', ')}.`]
        : []),
      ...(diverging.length
        ? [
            `Asked again because the self-rating and the answers of the last week differ (show the kid both): ${diverging.join(', ')}.`,
          ]
        : []),
    ].join(' ');
  }
}
