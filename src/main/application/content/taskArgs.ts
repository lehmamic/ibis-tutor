import { z } from 'zod';

export const questionPart = z.union([z.string(), z.object({ big: z.string(), lang: z.string().optional() })]);

export const variantArgs = {
  question: z.array(questionPart).min(1).max(6),
  choices: z.array(z.string()).max(5).optional(),
  solutions: z.array(z.string()).max(6).optional(),
  values: z.record(z.string(), z.union([z.number(), z.string(), z.array(z.number())])).optional(),
  hint: z.string(),
  explain: z.string(),
  level: z.number().int().min(1).max(5).optional(),
};
