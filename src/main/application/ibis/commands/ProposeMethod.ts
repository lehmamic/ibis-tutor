import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const proposeMethodArgs = { topicId: requiredText(60), method: requiredText(40) };

const schema = z.object({ kidId, token, args: z.object(proposeMethodArgs) });
type Input = z.output<typeof schema>;

export const ProposeMethodCommand = defineCommand<string>()('ProposeMethod', schema, { contentLock: () => true });

export class ProposeMethodCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<IbisDeps, 'ibis' | 'topics' | 'methods'>;

  constructor(deps: Pick<IbisDeps, 'ibis' | 'topics' | 'methods'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    this.deps.ibis.talk(token, kidId);
    const methods = this.deps.methods.list();
    const method = methods.find((m) => m.id === args.method);
    if (!method)
      throw new Error(
        `Unknown method ${args.method}. Methods: ${methods.map((m) => `${m.id} («${m.name}»)`).join(', ')}.`,
      );
    const book = await this.deps.topics.load(kidId);
    const topic = book.canonical(args.topicId);
    if (!topic) throw new Error(`Unknown topic ${args.topicId}. Use a topic id from get_overview.`);
    if (book.proposeMethod(topic.id, method.id) === 'parentsChose')
      throw new Error(
        `The parents chose the method «${this.deps.methods.ofTopic(topic.state).name}» for topic ${topic.id}. Keep it.`,
      );
    return `Topic ${topic.id} uses the method «${method.name}» now. The parents can change it.`;
  }
}
