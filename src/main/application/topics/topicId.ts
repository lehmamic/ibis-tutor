import { z } from 'zod';

import { kidIssue } from '../schemas.ts';

const TOPIC_ID = /^[a-z0-9-]{1,60}$/;

// Why a message for the kid: a broken id is a topic that is not there, and the kid reads it on the topic page.
export const topicId = z
  .unknown()
  .optional()
  .transform((v) => String(v ?? '').trim())
  .superRefine((id, ctx) => {
    if (!TOPIC_ID.test(id)) kidIssue(ctx, 'Dieses Thema gibt es nicht.');
  })
  .meta({ type: 'string', maxLength: 60 });
