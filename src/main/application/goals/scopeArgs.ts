import { z } from 'zod';

import type { LimitChange } from '../../domain/goals/Goal.ts';
import { AIM_LENGTH, LIMIT_KINDS, LIMIT_TEXT_LENGTH, type LimitKind } from '../../domain/goals/types.ts';
import { RuleError } from '../../domain/RuleError.ts';
import { optionalList, optionalText, text } from '../schemas.ts';

const MAX_FILTERS = 20;
const ID_LENGTH = 60;
const TAG_LENGTH = 60;

const kinds = optionalList(LIMIT_KINDS.length, 10)
  .transform((v) => v?.filter((k): k is LimitKind => (LIMIT_KINDS as readonly string[]).includes(k)))
  .meta({ type: 'array', items: { type: 'string', enum: [...LIMIT_KINDS] } });

export const limitArgs = z.object({
  text: text(LIMIT_TEXT_LENGTH),
  kinds: kinds.optional(),
  materialIds: optionalList(MAX_FILTERS, ID_LENGTH),
  tags: optionalList(MAX_FILTERS, TAG_LENGTH),
});

export const scopeArgs = z.object({
  topicIds: optionalList(MAX_FILTERS, ID_LENGTH),
  limit: limitArgs.optional(),
  listening: z.boolean().optional(),
});

export const aimArg = optionalText(AIM_LENGTH);

export type LimitArgs = z.output<typeof limitArgs>;

const resolution = (limit: LimitArgs): LimitChange => ({
  text: limit.text,
  ...(limit.kinds?.length ? { kinds: limit.kinds } : {}),
  ...(limit.materialIds?.filter(Boolean).length ? { materialIds: limit.materialIds.filter(Boolean) } : {}),
  ...(limit.tags?.filter(Boolean).length ? { tags: limit.tags.filter(Boolean) } : {}),
});

export const limitChange = (limit: LimitArgs): LimitChange => {
  const change = resolution(limit);
  if (!limit.text && Object.keys(change).length > 1)
    throw new RuleError(
      'Schreib die Eingrenzung in deinen Worten auf.',
      "A limit needs text: the kid's own words (for example «nur Wörter S. 10–11»). Put them in limit.text.",
    );
  return change;
};
