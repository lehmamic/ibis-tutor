export const FEEDBACK_KINDS = ['bug', 'idea', 'question'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const TECH_DETAIL_KEYS = ['app', 'os', 'claude', 'page', 'channel'] as const;
export type TechDetailKey = (typeof TECH_DETAIL_KEYS)[number];

export type TechDetail = { key: TechDetailKey; value: string };

export type FeedbackText = {
  kind: FeedbackKind;
  title: string;
  description: string;
  steps: string;
  actual: string;
  expected: string;
};

export type FeedbackChoices = { screenshot: boolean; log: boolean; details: TechDetailKey[] };

export type FeedbackStatus = 'draft' | 'sent';

export type FeedbackRecord = {
  id: string;
  status: FeedbackStatus;
  createdAt: string;
  sentAt?: string;
  text: FeedbackText;
  choices: FeedbackChoices;
  details: TechDetail[];
};

export type FeedbackSource = { captureId: string } | { feedbackId: string };
