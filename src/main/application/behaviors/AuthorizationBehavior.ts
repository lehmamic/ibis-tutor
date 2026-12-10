import { KidError } from '../../domain/KidError.ts';
import type { IAccessContext } from '../abstractions/IAccessContext.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { IIbisSessions } from '../abstractions/IIbisSessions.ts';
import type { AnyRequestType } from '../abstractions/Mediator.ts';
import { CONVERSATION_ENDED } from '../ibis/runningPractice.ts';
import type { Behavior, Next } from './Behavior.ts';

// Why: without a context, assume a password exists and it is not the first start, so conditional rules stay strict.
const OPEN: IAccessContext = {
  hasPassword: async () => true,
  isFirstStart: async () => false,
  updateReady: () => false,
};

export const PARENTS_NEEDED = 'Dafür braucht es das Eltern-Passwort.';

export type Conversations = Pick<IIbisSessions, 'isLive'>;

const conversationOf = (input: unknown): { kidId?: unknown; token?: unknown } =>
  typeof input === 'object' && input !== null ? input : {};

export class AuthorizationBehavior implements Behavior {
  private readonly actor: ICurrentActor;
  private readonly context: IAccessContext;
  private readonly conversations: Conversations;

  constructor(actor: ICurrentActor, conversations: Conversations, context: IAccessContext = OPEN) {
    this.actor = actor;
    this.context = context;
    this.conversations = conversations;
  }

  async handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    const access = typeof type.access === 'function' ? await type.access(input, this.context) : type.access;
    if (access === 'parents' || access === 'parentsQuiet') {
      if (this.actor.actor !== 'kid' || !this.actor.parentsPresent()) throw new KidError(PARENTS_NEEDED);
      if (access === 'parents') this.actor.keepParentsPresent();
    }
    if (this.actor.actor === 'ibis') {
      const { kidId, token } = conversationOf(input);
      const live =
        typeof kidId === 'string' && this.conversations.isLive(typeof token === 'string' ? token : undefined, kidId);
      if (!live) throw new Error(CONVERSATION_ENDED);
    }
    return next(input);
  }
}
