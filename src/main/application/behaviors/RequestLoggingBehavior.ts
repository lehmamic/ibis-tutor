// RequestLoggingBehavior.ts – Logs every request with its duration, and the errors that are not meant for the kid.
// A RuleError becomes a KidError for the kid and the app, and its English text for Ibis.
import { KidError } from '../../domain/KidError.ts';
import { RuleError } from '../../domain/RuleError.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { ILogger } from '../abstractions/ILogger.ts';
import type { AnyRequestType } from '../abstractions/Mediator.ts';
import type { Behavior, Next } from './Behavior.ts';

export class RequestLoggingBehavior implements Behavior {
  private readonly logger: ILogger;
  private readonly actor: ICurrentActor;
  private readonly clock: { millis(): number };

  constructor(logger: ILogger, actor: ICurrentActor, clock: { millis(): number } = { millis: () => Date.now() }) {
    this.logger = logger;
    this.actor = actor;
    this.clock = clock;
  }

  async handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    const start = this.clock.millis();
    const actor = this.actor.actor;
    try {
      const result = await next(input);
      this.logger.debug(`[${type.name}] by ${actor} in ${this.clock.millis() - start} ms`);
      return result;
    } catch (e) {
      const error = e instanceof RuleError ? (actor === 'ibis' ? new Error(e.message) : new KidError(e.forKid)) : e;
      // A KidError is a message for a person, and Ibis' wrong tool calls go back to Claude: neither is a bug.
      if (!(error instanceof KidError) && actor !== 'ibis')
        this.logger.error(`[${type.name}] by ${actor} failed after ${this.clock.millis() - start} ms`, error);
      else this.logger.debug(`[${type.name}] by ${actor} refused: ${(error as Error).message}`);
      throw error;
    }
  }
}
