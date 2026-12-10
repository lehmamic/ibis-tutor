// materialSchemas.ts – Where material goes (from a subject or topic page) and a correction of it, clipped like the
// window always sent them.
import { z } from 'zod';

import type { MaterialChange, MaterialContext } from '../../../shared/contracts/inputs.ts';

const clip = (v: unknown, n: number) =>
  String(v ?? '')
    .trim()
    .slice(0, n);
const optional = (v: unknown, n: number) => (v !== undefined ? clip(v, n) : undefined);

// Only with a subject; the job runner checks that subject and topic are still there.
export const materialContext = z
  .unknown()
  .optional()
  .transform((v): MaterialContext | undefined => {
    const c = v && typeof v === 'object' ? (v as MaterialContext) : undefined;
    if (!c?.subjectId) return undefined;
    return { subjectId: clip(c.subjectId, 20), ...(c.topicId ? { topicId: clip(c.topicId, 60) } : {}) };
  });

export const materialChange = z
  .unknown()
  .optional()
  .transform((v): MaterialChange => {
    const c = (v && typeof v === 'object' ? v : {}) as MaterialChange;
    return {
      subject: optional(c.subject, 20),
      subjectName: optional(c.subjectName, 30),
      topicId: optional(c.topicId, 60),
      topicName: optional(c.topicName, 40),
      topics: Array.isArray(c.topics) ? c.topics.map((t) => clip(t, 60)) : undefined,
      goalId: optional(c.goalId, 60),
    };
  });
