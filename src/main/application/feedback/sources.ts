import type { FeedbackChoices, FeedbackSource, TechDetail } from '../../domain/feedback/types.ts';
import { KidError } from '../../domain/KidError.ts';
import type { FeedbackAttachments } from '../abstractions/IFeedback.ts';
import type { FeedbackDeps } from './FeedbackDeps.ts';

export const CAPTURE_GONE = 'Das Formular ist nicht mehr aktuell. Schliesse es und öffne es nochmals.';
export const FEEDBACK_GONE = 'Dieses Feedback gibt es nicht mehr.';

export type LoadedSource = {
  id: string;
  createdAt: string;
  attachments: FeedbackAttachments;
  details: TechDetail[];
};

export async function loadSource(deps: FeedbackDeps, source: FeedbackSource): Promise<LoadedSource> {
  if ('captureId' in source) {
    const capture = deps.captures.get(source.captureId);
    if (!capture) throw new KidError(CAPTURE_GONE);
    return {
      id: source.captureId,
      createdAt: deps.clock.now(),
      attachments: { screenshot: capture.screenshot, log: capture.log },
      details: capture.details,
    };
  }
  const stored = await deps.store.read(source.feedbackId);
  if (!stored) throw new KidError(FEEDBACK_GONE);
  return {
    id: stored.record.id,
    createdAt: stored.record.createdAt,
    attachments: stored.attachments,
    details: stored.record.details,
  };
}

export function chosenAttachments(attachments: FeedbackAttachments, choices: FeedbackChoices): FeedbackAttachments {
  return {
    screenshot: choices.screenshot ? attachments.screenshot : null,
    log: choices.log ? attachments.log : '',
  };
}

export function choicesKept(attachments: FeedbackAttachments, choices: FeedbackChoices): FeedbackChoices {
  return { screenshot: !!attachments.screenshot, log: !!attachments.log, details: choices.details };
}
