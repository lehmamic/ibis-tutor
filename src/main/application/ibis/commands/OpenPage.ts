import { z } from 'zod';

import { GLOSSARY_FOCUS, IBIS_PAGES, type IbisPage, type IbisPageTarget } from '../../../../shared/contracts/inputs.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, strictOneOf, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const openPageArgs = {
  page: strictOneOf(IBIS_PAGES),
  focus: filledText(60),
  subjectId: filledText(20),
  topicId: filledText(60),
};

const PAGES_OF_A_SUBJECT: readonly IbisPage[] = ['subject', 'topic', 'glossary', 'reference'];
const PAGES_OF_A_TOPIC: readonly IbisPage[] = ['topic', 'reference'];

const args = z
  .object(openPageArgs)
  .superRefine((a, ctx) => {
    if (PAGES_OF_A_TOPIC.includes(a.page) && !a.topicId)
      ctx.addIssue({ code: 'custom', message: `The page ${a.page} needs a topicId (ids from get_overview).` });
    else if (PAGES_OF_A_SUBJECT.includes(a.page) && !a.topicId && !a.subjectId)
      ctx.addIssue({ code: 'custom', message: `The page ${a.page} needs a subjectId (ids from get_overview).` });
  })
  .transform((a) => ({ ...a, focus: a.focus ?? (a.page === 'glossary' ? GLOSSARY_FOCUS : undefined) }));

const schema = z.object({ kidId, token, args });
type Input = z.output<typeof schema>;
type Args = Input['args'];

// Why no UnitOfWork: it only switches the page of the window; nothing of the kid's data is written.
export const OpenPageCommand = defineCommand<string>()('OpenPage', schema, { unitOfWork: false });

export class OpenPageCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<IbisDeps, 'ibis' | 'topics' | 'subjects'>;

  constructor(deps: Pick<IbisDeps, 'ibis' | 'topics' | 'subjects'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const talk = this.deps.ibis.talk(token, kidId);
    const { page, focus } = args;
    const target = PAGES_OF_A_SUBJECT.includes(page) ? await this.#target(kidId, args) : undefined;
    if (!talk.openPage(page, focus, target))
      throw new Error('The kid is practising right now. Do not open pages until the practice is finished.');
    return 'Opened ' + page + '.';
  }

  async #target(kidId: string, { page, subjectId, topicId }: Args): Promise<IbisPageTarget> {
    if (topicId) {
      const topic = (await this.deps.topics.read(kidId)).canonical(topicId);
      if (!topic) throw new Error(`Unknown topic ${topicId}. Use a topic id from get_overview.`);
      if (subjectId && subjectId !== topic.subject)
        throw new Error(`Topic ${topicId} belongs to subject ${topic.subject}, not ${subjectId}.`);
      return PAGES_OF_A_TOPIC.includes(page)
        ? { subjectId: topic.subject, topicId: topic.id }
        : { subjectId: topic.subject };
    }
    const known = (await this.deps.subjects.read(kidId)).byId(subjectId);
    if (!known) throw new Error(`Unknown subject ${subjectId}. Use a subject id from get_overview.`);
    return { subjectId: known.id };
  }
}
