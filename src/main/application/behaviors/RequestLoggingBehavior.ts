import { KidError } from '../../domain/KidError.ts';
import { RuleError } from '../../domain/RuleError.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { ILogger } from '../abstractions/ILogger.ts';
import type { IStopwatch } from '../abstractions/IStopwatch.ts';
import type { AnyRequestType } from '../abstractions/Mediator.ts';
import type { Behavior, Next } from './Behavior.ts';

export class RequestLoggingBehavior implements Behavior {
  private readonly logger: ILogger;
  private readonly actor: ICurrentActor;
  private readonly clock: IStopwatch;

  constructor(logger: ILogger, actor: ICurrentActor, clock: IStopwatch) {
    this.logger = logger;
    this.actor = actor;
    this.clock = clock;
  }

  async handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    const start = this.clock.millis();
    const actor = this.actor.actor;
    const fields = () => ({ request: type.name, actor, durationMs: this.clock.millis() - start });
    try {
      const result = await next(input);
      this.logger.debug('requests', 'request.done', fields());
      return result;
    } catch (e) {
      const error = e instanceof RuleError ? (actor === 'ibis' ? new Error(e.message) : new KidError(e.forKid)) : e;
      // Why not logged: a KidError is a message for a person, and Ibis' wrong tool calls go back to Claude.
      if (!(error instanceof KidError) && actor !== 'ibis')
        this.logger.error('requests', 'request.failed', fields(), error);
      else this.logger.debug('requests', 'request.refused', fields());
      throw error;
    }
  }
}
