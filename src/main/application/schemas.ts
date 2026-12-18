import { z } from 'zod';

import { DATE } from '../domain/goals/types.ts';
import { languageTag } from '../domain/languages/languageTag.ts';

// Why clip instead of refuse: the window always sent clipped values; only a broken kid id is refused.
// Why meta: the MCP tools take these shapes too, so Claude sees the type while the window stays lenient.
const STRING = { type: 'string' } as const;
const STRINGS = { type: 'array', items: STRING } as const;
export const clip = (value: unknown, n: number): string =>
  String(value ?? '')
    .trim()
    .slice(0, n);

export const kidId = z.string().regex(/^[a-z0-9-]{1,40}$/, 'a kid id has 1–40 lowercase letters, digits or dashes');

export const text = (n: number) =>
  z
    .unknown()
    .optional()
    .transform((v) => clip(v, n))
    .meta({ ...STRING, maxLength: n });

export const optionalText = (n: number) =>
  z
    .unknown()
    .optional()
    .transform((v) => (v === undefined ? undefined : clip(v, n)))
    .meta({ ...STRING, maxLength: n });

export const filledText = (n: number) =>
  z
    .unknown()
    .optional()
    .transform((v) => clip(v, n) || undefined)
    .meta({ ...STRING, maxLength: n });

export const textOr = (n: number, fallback: string) =>
  text(n)
    .transform((v) => v || fallback)
    .meta({ ...STRING, maxLength: n });

// Why ignore instead of refuse: the window and Claude always got the default for a date that is no YYYY-MM-DD.
export const optionalDate = filledText(10)
  .transform((v) => (v && DATE.test(v) ? v : undefined))
  .meta({ ...STRING, format: 'date' });

export const count = z
  .unknown()
  .transform((v) => Math.max(0, Math.round(Number(v)) || 0))
  .meta({ type: 'integer', minimum: 0 });

export const optionalList = (max: number, n: number) =>
  z
    .unknown()
    .optional()
    .transform((v) => (Array.isArray(v) ? v.slice(0, max).map((t) => clip(t, n)) : undefined))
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
    .min(1, 'must not be empty')
    .transform((s) => s.slice(0, n))
    .meta({ ...STRING, minLength: 1, maxLength: n });

// Why refuse instead of clip: Claude meant every item, so a longer list is a mistake it should see and fix.
export const boundedList = (max: number, n: number) =>
  z
    .unknown()
    .optional()
    .transform((v, ctx) => {
      if (v !== undefined && !Array.isArray(v)) {
        ctx.addIssue({ code: 'custom', message: 'must be a list' });
        return z.NEVER;
      }
      const items = (v ?? []).map((t) => clip(t, n)).filter(Boolean);
      if (items.length <= max) return items;
      ctx.addIssue({ code: 'custom', message: `at most ${max} items` });
      return z.NEVER;
    })
    .meta({ ...STRINGS, maxItems: max, items: { ...STRING, maxLength: n } });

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

export const SUBJECT_ID_LENGTH = 20;

const LANGUAGES_MAX = 6;
const LANGUAGE_NEEDED = 'Diese Sprache kennt die App nicht.';

export const oneLanguage = z
  .unknown()
  .transform((v, ctx) => {
    const tag = languageTag(v);
    if (tag) return tag;
    kidIssue(ctx, LANGUAGE_NEEDED);
    return z.NEVER;
  })
  .meta(STRING);

export const languageTags = z.array(oneLanguage).max(LANGUAGES_MAX);

export const strictTag = z
  .string()
  .refine((v) => languageTag(v) !== undefined, 'must be a language tag (BCP 47), for example fr-FR')
  .meta({ ...STRING, description: 'language of the text as a BCP 47 tag, for example fr-FR, en-GB, ru-RU' });
