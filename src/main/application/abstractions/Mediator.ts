// Mediator.ts – The one way IPC channels and MCP tools start a use case (ADR-002).
//
// A use case is a request type (a command changes something, a query only reads) and its handler. The
// request type carries the zod schema the Validation behavior checks the input with. The mediator and its
// behaviors come with CA 5.
import type { z } from "zod";

export type RequestKind = "command" | "query";

export interface RequestType<TInput, TResponse> {
  readonly kind: RequestKind;
  readonly name: string;
  readonly schema: z.ZodType<TInput>;
  // Never set: it only carries the response type to Mediator.send.
  readonly response?: TResponse;
}

export interface RequestHandler<TInput, TResponse> {
  handle(input: TInput): Promise<TResponse>;
}

export interface Mediator {
  send<TInput, TResponse>(type: RequestType<TInput, TResponse>, input: TInput): Promise<TResponse>;
}

export const defineCommand =
  <TResponse = void>() =>
  <TInput>(name: string, schema: z.ZodType<TInput>): RequestType<TInput, TResponse> => ({ kind: "command", name, schema });

export const defineQuery =
  <TResponse>() =>
  <TInput>(name: string, schema: z.ZodType<TInput>): RequestType<TInput, TResponse> => ({ kind: "query", name, schema });
