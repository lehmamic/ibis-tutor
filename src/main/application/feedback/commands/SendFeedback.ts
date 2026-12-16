import type { z } from 'zod';

import { type IssueOverflow, issueUrl } from '../../../domain/feedback/issueUrl.ts';
import type { FeedbackRecord } from '../../../domain/feedback/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { FeedbackDeps } from '../FeedbackDeps.ts';
import { feedbackInput } from '../feedbackSchemas.ts';
import { choicesKept, chosenAttachments, loadSource } from '../sources.ts';

export const SENT_KEPT = 5;

type Input = z.output<typeof feedbackInput>;

export type FeedbackClipboard = 'image' | 'text' | 'none';
export type SentFeedback = {
  feedbackId: string;
  clipboard: FeedbackClipboard;
  overflow: IssueOverflow;
  screenshot: boolean;
};

export const SendFeedbackCommand = defineCommand<SentFeedback>()('SendFeedback', feedbackInput, {
  access: 'parents',
  folder: 'none',
});

export class SendFeedbackCommandHandler implements RequestHandler<Input, SentFeedback> {
  private readonly deps: FeedbackDeps;

  constructor(deps: FeedbackDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<SentFeedback> {
    const { desk, store, captures, clock, logger } = this.deps;
    const source = await loadSource(this.deps, input);
    const attachments = chosenAttachments(source.attachments, input.choices);
    const details = source.details.filter((d) => input.choices.details.includes(d.key));
    const issue = issueUrl({
      text: input.text,
      details,
      log: attachments.log,
      screenshot: !!attachments.screenshot,
    });
    const clipboard = await this.#fillClipboard(
      issue.overflow === 'textTooLong' ? issue.fullText : null,
      attachments.screenshot,
    );
    await desk.openIssue(issue.url);
    const record: FeedbackRecord = {
      id: source.id,
      status: 'sent',
      createdAt: source.createdAt,
      sentAt: clock.now(),
      text: input.text,
      choices: choicesKept(attachments, input.choices),
      details: source.details,
    };
    await store.write(record, attachments);
    if ('captureId' in input) captures.drop(input.captureId);
    else this.deps.window.news('feedback');
    await store.pruneSent(SENT_KEPT).catch((e: unknown) => logger.warn('feedback', 'feedback.prune.failed', {}, e));
    logger.info('feedback', 'feedback.sent', { kind: input.text.kind, overflow: issue.overflow, clipboard });
    return { feedbackId: source.id, clipboard, overflow: issue.overflow, screenshot: !!attachments.screenshot };
  }

  async #fillClipboard(text: string | null, screenshot: Buffer | null): Promise<FeedbackClipboard> {
    if (text !== null) {
      await this.deps.desk.copyText(text);
      return 'text';
    }
    if (!screenshot) return 'none';
    await this.deps.desk.copyImage(screenshot);
    return 'image';
  }
}
