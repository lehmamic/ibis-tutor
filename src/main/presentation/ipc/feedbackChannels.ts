import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { CopyFeedbackCommand } from '../../application/feedback/commands/CopyFeedback.ts';
import { DiscardFeedbackCommand } from '../../application/feedback/commands/DiscardFeedback.ts';
import { PrepareFeedbackCommand } from '../../application/feedback/commands/PrepareFeedback.ts';
import { SendFeedbackCommand } from '../../application/feedback/commands/SendFeedback.ts';
import { ShowFeedbackFilesCommand } from '../../application/feedback/commands/ShowFeedbackFiles.ts';
import { SubmitFeedbackCommand } from '../../application/feedback/commands/SubmitFeedback.ts';
import { GetFeedbackDraftQuery } from '../../application/feedback/queries/GetFeedbackDraft.ts';
import { ListFeedbackDraftsQuery } from '../../application/feedback/queries/ListFeedbackDrafts.ts';
import { fields, id, type Register, sendFromWindow } from './channels.ts';

export function registerFeedbackChannels(register: Register, mediator: Mediator): void {
  register('feedback:prepare', (page, logKeys) =>
    sendFromWindow(mediator, PrepareFeedbackCommand, logKeys === undefined ? { page } : { page, logKeys }),
  );
  register('feedback:send', (input) => sendFromWindow(mediator, SendFeedbackCommand, fields(input)));
  register('feedback:submit', (input) => sendFromWindow(mediator, SubmitFeedbackCommand, fields(input)));
  register('feedback:drafts', () => mediator.send(ListFeedbackDraftsQuery, {}));
  register('feedback:draft', (feedbackId) => mediator.send(GetFeedbackDraftQuery, { feedbackId: id(feedbackId) }));
  register('feedback:discard', (feedbackId) => mediator.send(DiscardFeedbackCommand, { feedbackId: id(feedbackId) }));
  register('feedback:show', (feedbackId) => mediator.send(ShowFeedbackFilesCommand, { feedbackId: id(feedbackId) }));
  register('feedback:copy', (feedbackId, what) =>
    sendFromWindow(mediator, CopyFeedbackCommand, { feedbackId: id(feedbackId), what }),
  );
}
