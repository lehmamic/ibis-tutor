import { KidError } from '../../domain/KidError.ts';
import type { IAccessContext } from '../abstractions/IAccessContext.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { AnyRequestType } from '../abstractions/Mediator.ts';
import type { Behavior, Next } from './Behavior.ts';

// Why: without a context, assume a password exists and it is not the first start, so conditional rules stay strict.
const OPEN: IAccessContext = {
  hasPassword: async () => true,
  isFirstStart: async () => false,
  updateReady: () => false,
};

export const PARENTS_NEEDED = 'Dafür braucht es das Eltern-Passwort.';

export class AuthorizationBehavior implements Behavior {
  private readonly actor: ICurrentActor;
  private readonly context: IAccessContext;

  constructor(actor: ICurrentActor, context: IAccessContext = OPEN) {
    this.actor = actor;
    this.context = context;
  }

  async handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    const access = typeof type.access === 'function' ? await type.access(input, this.context) : type.access;
    if (access === 'parents') {
      if (this.actor.actor !== 'kid' || !this.actor.parentsPresent()) throw new KidError(PARENTS_NEEDED);
      this.actor.keepParentsPresent();
    }
    return next(input);
  }
}
