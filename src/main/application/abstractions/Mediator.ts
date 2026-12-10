import type { z } from 'zod';

import { KidError } from '../../domain/KidError.ts';
import type { IAccessContext } from './IAccessContext.ts';
import type { Actor } from './ICurrentActor.ts';

export type RequestKind = 'command' | 'query';

// Why parentsQuiet: a background read (live log polling) needs the open lock but must not keep it open.
export type Access = 'parents' | 'parentsQuiet' | undefined;
export type AccessRule<TInput> = 'parents' | ((input: TInput, context: IAccessContext) => Access | Promise<Access>);

export interface RequestOptions<TInput> {
  readonly access?: AccessRule<TInput>;
  readonly folder?: 'needed' | 'none';
  // Why no lock: a request that only changes Ibis' panel or Ibis' own journal writes none of the kid's data.
  readonly unitOfWork?: false;
  readonly contentLock?: (input: TInput, actor: Actor) => boolean;
  readonly profileLock?: boolean;
  // Why: a practice Ibis ends or replaces saves the session and ticks off the plan step; that is news for the next
  // talk, unlike Ibis' own changes.
  readonly ibisNews?: true;
}

export interface RequestType<TInput, TResponse, TRaw = TInput> extends RequestOptions<TInput> {
  readonly kind: RequestKind;
  readonly name: string;
  readonly schema: z.ZodType<TInput, TRaw>;
  // Why: never set; it only carries the response type to Mediator.send.
  readonly response?: TResponse;
}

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

export const FALLBACK = 'Das hat nicht geklappt. Lade die Seite neu und versuch es nochmals.';

export const messageFor = (e: unknown): string => (e instanceof KidError ? e.message : FALLBACK);
