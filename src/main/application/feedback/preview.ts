import type { FeedbackSource, TechDetail } from '../../domain/feedback/types.ts';
import type { FeedbackAttachments } from '../abstractions/IFeedback.ts';

export type FeedbackPreview = {
  source: FeedbackSource;
  screenshot: string | null;
  log: string;
  details: TechDetail[];
};

export const pngDataUrl = (png: Buffer | null) => (png ? `data:image/png;base64,${png.toString('base64')}` : null);

export const previewOf = (
  source: FeedbackSource,
  attachments: FeedbackAttachments,
  details: TechDetail[],
): FeedbackPreview => ({ source, screenshot: pngDataUrl(attachments.screenshot), log: attachments.log, details });
