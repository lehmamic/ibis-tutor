// schemas.ts – The pieces of the request schemas. They clip and default like the window always did, instead of
// refusing: a long title is cut, a missing list is empty. Only a broken kid id is refused.
import { z } from 'zod';

export const kidId = z.string().regex(/^[a-z0-9-]{1,40}$/, 'a kid id has 1–40 lowercase letters, digits or dashes');

// Any value as trimmed text of at most n characters ("" for nothing).
export const text = (n: number) =>
  z
    .unknown()
    .optional()
    .transform((v) =>
      String(v ?? '')
        .trim()
        .slice(0, n),
    );

// Text that may be left out: undefined stays undefined.
export const optionalText = (n: number) =>
  z
    .unknown()
    .optional()
    .transform((v) =>
      v === undefined
        ? undefined
        : String(v ?? '')
            .trim()
            .slice(0, n),
    );

// Text that counts only when it is not empty.
export const filledText = (n: number) =>
  z
    .unknown()
    .optional()
    .transform(
      (v) =>
        String(v ?? '')
          .trim()
          .slice(0, n) || undefined,
    );

// A list of texts: at most max entries of at most n characters; not a list counts as left out.
export const optionalList = (max: number, n: number) =>
  z
    .unknown()
    .optional()
    .transform((v) =>
      Array.isArray(v)
        ? v.slice(0, max).map((t) =>
            String(t ?? '')
              .trim()
              .slice(0, n),
          )
        : undefined,
    );
export const list = (max: number, n: number) => optionalList(max, n).transform((v) => v ?? []);

// One of the allowed values, else left out (an unknown value was always ignored).
export const oneOf = <const T extends readonly string[]>(values: T) =>
  z
    .unknown()
    .optional()
    .transform((v): T[number] | undefined => (values.includes(v as string) ? (v as T[number]) : undefined));

// The arguments of an MCP tool: the MCP server checked them against the tool's shape already. The request checks
// who sends them (the kid and the token of the running conversation).
export const toolArgs = <T extends object>() =>
  z.custom<T>((v) => typeof v === 'object' && v !== null && !Array.isArray(v));
export const token = z.string().regex(/^\w{1,100}$/, 'a token is a word');
