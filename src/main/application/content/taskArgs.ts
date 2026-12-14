import { z } from 'zod';

import { MAX_HINT_STEPS } from '../../domain/content/hintSteps.ts';
import { CHECK_WAYS } from '../../domain/content/mathContent.ts';

export const questionPart = z.union([z.string(), z.object({ big: z.string(), lang: z.string().optional() })]);

export const variantArgs = {
  question: z.array(questionPart).min(1).max(6),
  choices: z.array(z.string()).max(5).optional(),
  solutions: z.array(z.string()).max(6).optional(),
  values: z.record(z.string(), z.union([z.number(), z.string(), z.array(z.number())])).optional(),
  hint: z.union([z.string(), z.array(z.string()).min(1).max(MAX_HINT_STEPS)]),
  explain: z.string(),
  level: z.number().int().min(1).max(5).optional(),
  check: z
    .object({ way: z.enum(CHECK_WAYS), result: z.string().trim().min(1).max(120), script: z.boolean().optional() })
    .optional(),
};
