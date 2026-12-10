// channels.ts – How a channel of the window is registered: it sends one request and the answer goes back; an error
// becomes { error } with a message for people (errors.ts). The behaviors check the data folder, log and lock.
import { forKid } from './errors.ts';

export type Register = (channel: string, run: (...args: unknown[]) => Promise<unknown>) => void;

type Fields = Record<string, unknown>;
export const fields = (value: unknown): Fields => (value && typeof value === 'object' ? (value as Fields) : {});
// The kid id is checked by the request's schema (ValidationBehavior); here it only gets its type.
export const id = (value: unknown) => value as string;

type Handle = (channel: string, listener: (event: unknown, ...args: unknown[]) => Promise<unknown>) => void;

export function viaMediator(handle: Handle): Register {
  return (channel, run) => {
    handle(channel, async (_e, ...args) => {
      try {
        return await run(...args);
      } catch (err) {
        return { error: forKid(err) };
      }
    });
  };
}
