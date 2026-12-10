import { type Mediator, messageFor, type RequestType } from '../../application/abstractions/Mediator.ts';

export type Register = (channel: string, run: (...args: unknown[]) => Promise<unknown>) => void;

type Fields = Record<string, unknown>;
export const fields = (value: unknown): Fields => (value && typeof value === 'object' ? (value as Fields) : {});
// Why: a bare cast is enough; the request's schema checks the kid id (ValidationBehavior).
export const id = (value: unknown) => value as string;
// Why: the window's values are unknown here; the request's schema checks every field (ValidationBehavior).
export const sendFromWindow = <TInput, TResponse, TRaw>(
  mediator: Mediator,
  type: RequestType<TInput, TResponse, TRaw>,
  input: Fields,
) => mediator.send(type, input as TRaw);

type Handle = (channel: string, listener: (event: unknown, ...args: unknown[]) => Promise<unknown>) => void;

export function viaMediator(handle: Handle): Register {
  return (channel, run) => {
    handle(channel, async (_e, ...args) => {
      try {
        return await run(...args);
      } catch (err) {
        return { error: messageFor(err) };
      }
    });
  };
}
