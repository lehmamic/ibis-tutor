import type { AnyRequestType } from '../abstractions/Mediator.ts';
import type { Behavior, Next } from './Behavior.ts';

export class ValidationBehavior implements Behavior {
  handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    const parsed = type.schema.safeParse(input);
    if (!parsed.success) {
      const problems = parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
      return Promise.reject(new Error(`Invalid input for ${type.name}: ${problems}`));
    }
    return next(parsed.data);
  }
}
