// Mediator.ts – The one way IPC channels and MCP tools start a use case (ADR-002).
//
// A use case is a request type (a command changes something, a query only reads) and its handler. The
// request type carries the zod schema the Validation behavior checks the input with; the schema may clip or
// default the raw input, so its output (what the handler gets) can differ from its input (what is sent).
import type { z } from 'zod';

import type { IAccessContext } from './IAccessContext.ts';
import type { Actor } from './ICurrentActor.ts';

export type RequestKind = 'command' | 'query';

// Who may send a request, decided per input: "parents" (only after the parents' password, or in the adults mode)
// or undefined (everyone). See AuthorizationBehavior.
export type Access = 'parents' | undefined;
export type AccessRule<TInput> = 'parents' | ((input: TInput, context: IAccessContext) => Access | Promise<Access>);

export interface RequestOptions<TInput> {
  readonly access?: AccessRule<TInput>;
  // "none": the request does not touch the data folder, so it runs while the folder is missing or moving
  // (settings, the parents' password, updates). Default "needed", see DataFolderBehavior.
  readonly folder?: 'needed' | 'none';
  // false: the request only drives a running Ibis conversation, which sends its own commands. It takes no kid
  // lock (the locks are not re-entrant) and saves nothing itself, see UnitOfWorkBehavior.
  readonly unitOfWork?: false;
  // The command also changes content (topics …): the UnitOfWork then takes the content lock before the plan lock.
  readonly contentLock?: (input: TInput, actor: Actor) => boolean;
  // The command also changes the profile (stars, streak): the UnitOfWork then takes the profile lock last.
  readonly profileLock?: boolean;
}

export interface RequestType<TInput, TResponse, TRaw = TInput> extends RequestOptions<TInput> {
  readonly kind: RequestKind;
  readonly name: string;
  readonly schema: z.ZodType<TInput, TRaw>;
  // Never set: it only carries the response type to Mediator.send.
  readonly response?: TResponse;
}

// Any request type, for code that does not care about its input and response (the behaviors).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the input type sits in both directions (schema and handler), so only any fits every request
export type AnyRequestType = RequestType<any, unknown, any>;

export interface RequestHandler<TInput, TResponse> {
  handle(input: TInput): Promise<TResponse>;
}

export interface Mediator {
  send<TInput, TResponse, TRaw>(type: RequestType<TInput, TResponse, TRaw>, input: TRaw): Promise<TResponse>;
}

export const defineCommand =
  <TResponse = void>() =>
  <TInput, TRaw = TInput>(
    name: string,
    schema: z.ZodType<TInput, TRaw>,
    options: RequestOptions<TInput> = {},
  ): RequestType<TInput, TResponse, TRaw> => ({
    kind: 'command',
    name,
    schema,
    ...options,
  });

export const defineQuery =
  <TResponse>() =>
  <TInput, TRaw = TInput>(
    name: string,
    schema: z.ZodType<TInput, TRaw>,
    options: RequestOptions<TInput> = {},
  ): RequestType<TInput, TResponse, TRaw> => ({
    kind: 'query',
    name,
    schema,
    ...options,
  });
