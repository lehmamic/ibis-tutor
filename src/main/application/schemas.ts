import { z } from 'zod';

// Why clip instead of refuse: the window always sent clipped values; only a broken kid id is refused.
export const kidId = z.string().regex(/^[a-z0-9-]{1,40}$/, 'a kid id has 1–40 lowercase letters, digits or dashes');

export const text = (n: number) =>
  z
    .unknown()
    .optional()
    .transform((v) =>
      String(v ?? '')
        .trim()
        .slice(0, n),
    );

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

// Why not refuse: an unknown value was always ignored.
export const oneOf = <const T extends readonly string[]>(values: T) =>
  z
    .unknown()
    .optional()
    .transform((v): T[number] | undefined => (values.includes(v as string) ? (v as T[number]) : undefined));

// Why no shape check here: the MCP server checked the arguments against the tool's shape already.
export const toolArgs = <T extends object>() =>
  z.custom<T>((v) => typeof v === 'object' && v !== null && !Array.isArray(v));
export const token = z.string().regex(/^\w{1,100}$/, 'a token is a word');
