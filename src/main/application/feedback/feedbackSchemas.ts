import { z } from 'zod';

import { FEEDBACK_KINDS, TECH_DETAIL_KEYS } from '../../domain/feedback/types.ts';
import { requiredText, text } from '../schemas.ts';

export const MAX_TITLE = 200;
export const MAX_DESCRIPTION = 20_000;
export const MAX_PART = 4000;

export const feedbackId = z.string().regex(/^[a-z0-9-]{1,40}$/);

export const feedbackText = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  title: requiredText(MAX_TITLE),
  description: text(MAX_DESCRIPTION),
  steps: text(MAX_PART),
  actual: text(MAX_PART),
  expected: text(MAX_PART),
});

export const feedbackChoices = z.object({
  screenshot: z.boolean(),
  log: z.boolean(),
  details: z.array(z.enum(TECH_DETAIL_KEYS)).max(TECH_DETAIL_KEYS.length),
});

const filled = { text: feedbackText, choices: feedbackChoices };

export const feedbackInput = z.union([
  z.object({ captureId: feedbackId, ...filled }),
  z.object({ feedbackId, ...filled }),
]);
