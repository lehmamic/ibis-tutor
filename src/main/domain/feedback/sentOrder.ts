import type { FeedbackRecord } from './types.ts';

const sentTime = (record: FeedbackRecord): string => record.sentAt ?? record.createdAt;

export const newestSentFirst = (a: FeedbackRecord, b: FeedbackRecord): number => sentTime(b).localeCompare(sentTime(a));
