import { KidError } from '../../domain/KidError.ts';
import type { AnyRequestType } from '../abstractions/Mediator.ts';
import { isKidIssue } from '../schemas.ts';
import type { Behavior, Next } from './Behavior.ts';

export class ValidationBehavior implements Behavior {
  handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    const parsed = type.schema.safeParse(input);
    if (!parsed.success) {
      const { issues } = parsed.error;
      if (issues.every(isKidIssue)) return Promise.reject(new KidError(issues[0].message));
      const problems = issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
      return Promise.reject(new Error(`Invalid input for ${type.name}: ${problems}`));
    }
    return next(parsed.data);
  }
}
