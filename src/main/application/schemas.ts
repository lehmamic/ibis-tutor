import { z } from 'zod';

// Why clip instead of refuse: the window always sent clipped values; only a broken kid id is refused.
// Why meta: the MCP tools take these shapes too, so Claude sees the type while the window stays lenient.
const STRING = { type: 'string' } as const;
const STRINGS = { type: 'array', items: STRING } as const;
export const kidId = z.string().regex(/^[a-z0-9-]{1,40}$/, 'a kid id has 1–40 lowercase letters, digits or dashes');

export const text = (n: number) =>
  z
    .unknown()
    .optional()
    .transform((v) =>
      String(v ?? '')
        .trim()
        .slice(0, n),
    )
    .meta(STRING);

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
    )
    .meta(STRING);

export const filledText = (n: number) =>
  z
    .unknown()
    .optional()
    .transform(
      (v) =>
        String(v ?? '')
          .trim()
          .slice(0, n) || undefined,
    )
    .meta(STRING);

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
    )
    .meta({ ...STRINGS, maxItems: max });
export const filledList = (max: number, n: number) =>
  optionalList(max, n)
    .transform((v) => v?.filter(Boolean))
    .meta({ ...STRINGS, maxItems: max });
export const list = (max: number, n: number) =>
  optionalList(max, n)
    .transform((v) => v ?? [])
    .meta({ ...STRINGS, maxItems: max });

// Why not refuse: an unknown value from the window was always ignored; Claude's required fields use strictOneOf.
export const oneOf = <const T extends readonly string[]>(values: T) =>
  z
    .unknown()
    .optional()
    .transform((v): T[number] | undefined => (values.includes(v as string) ? (v as T[number]) : undefined))
    .meta({ ...STRING, enum: [...values] });

export const requiredText = (n: number) =>
  z
    .string()
    .trim()
    .min(1)
    .transform((s) => s.slice(0, n));

export const strictOneOf = <const T extends readonly [string, ...string[]]>(values: T) => z.enum(values);

// Why: a check whose message is for the kid marks its issue, so the validation turns it into a kid message.
const FOR_KID = { forKid: true } as const;
export const forKid = (message: string) => ({ message, params: FOR_KID });
export const kidIssue = (ctx: z.RefinementCtx, message: string) =>
  ctx.addIssue({ code: 'custom', message, params: FOR_KID });
export const isKidIssue = (issue: { code: string; params?: unknown }): boolean =>
  issue.code === 'custom' && (issue.params as { forKid?: unknown } | undefined)?.forKid === true;

export const password = z.unknown().transform((v) => (typeof v === 'string' ? v : ''));

export const token = z.string().regex(/^\w{1,100}$/, 'a token is a word');
