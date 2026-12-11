export type FeedbackKind = 'bug' | 'idea' | 'question';

export type TechDetailKey = 'app' | 'os' | 'claude' | 'page' | 'channel';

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

export type FeedbackSource = { captureId: string } | { feedbackId: string };

export type FeedbackPreview = {
  source: FeedbackSource;
  screenshot: string | null;
  log: string;
  details: TechDetail[];
};

export type FeedbackDraftView = FeedbackPreview & {
  source: { feedbackId: string };
  text: FeedbackText;
  choices: FeedbackChoices;
  createdAt: string;
};

export type FeedbackDraftItem = { id: string; kind: FeedbackKind; title: string; createdAt: string };

export type FeedbackClipboard = 'image' | 'text' | 'none';

export type SentFeedback = {
  feedbackId: string;
  clipboard: FeedbackClipboard;
  overflow: 'none' | 'attachmentsShortened' | 'textTooLong';
  screenshot: boolean;
};

export type FeedbackInput = FeedbackSource & { text: FeedbackText; choices: FeedbackChoices };
