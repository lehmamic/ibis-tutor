import type { FeedbackRecord, TechDetail } from '../../domain/feedback/types.ts';

export interface IFeedbackDesk {
  captureWindow(): Promise<Buffer | null>;
  osVersion(): string;
  copyImage(png: Buffer): Promise<void>;
  copyText(text: string): Promise<void>;
  openIssue(url: string): Promise<void>;
  showFolder(folder: string): void;
}

export type FeedbackAttachments = { screenshot: Buffer | null; log: string };

export type FeedbackCapture = FeedbackAttachments & { details: TechDetail[] };

export interface IFeedbackCaptures {
  // Why one at a time: only the newest form can be sent; an older capture would only hold a screenshot in memory.
  keep(id: string, capture: FeedbackCapture): void;
  get(id: string): FeedbackCapture | null;
  drop(id: string): void;
}

export type StoredFeedback = { record: FeedbackRecord; attachments: FeedbackAttachments };

export interface IFeedbackStore {
  write(record: FeedbackRecord, attachments: FeedbackAttachments): Promise<void>;
  read(id: string): Promise<StoredFeedback | null>;
  list(): Promise<FeedbackRecord[]>;
  remove(id: string): Promise<void>;
  folderOf(id: string): string;
  pruneSent(kept: number): Promise<void>;
}
