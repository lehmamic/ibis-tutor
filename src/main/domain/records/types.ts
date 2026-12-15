export const RECORD_KINDS = [
  'understood',
  'priorKnowledge',
  'misconceptionCorrected',
  'wobbling',
  'missionChanged',
] as const;

export type RecordKind = (typeof RECORD_KINDS)[number];

export type RecordAuthor = 'ibis' | 'parents' | 'app';

export type LearningRecord = {
  number: number;
  subject: string;
  topicIds: string[];
  kind: RecordKind;
  title: string;
  text: string;
  evidence?: string;
  implications?: string;
  itemIds?: string[];
  supersededBy?: number;
  created: string;
  by: RecordAuthor;
};
