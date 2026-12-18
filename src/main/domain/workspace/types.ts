export type MissionParts = {
  why: string;
  success: string[];
  notNow: string[];
  frame: string[];
};

export type ConfirmedBy = 'kid' | 'parents';

export type Mission = MissionParts & { confirmedBy: ConfirmedBy; updated: string };

export type PostponedMission = { postponed: string };

export type MissionEntry = Mission | PostponedMission;

export type MissionFile = Record<string, MissionEntry>;

export type Author = 'ibis' | 'parents';

export type NoteAuthor = Author | 'kid';

export type GlossaryTerm = {
  id: string;
  subject: string;
  term: string;
  definition: string;
  avoid: string[];
  evidence: string;
  created: string;
  updated: string;
};

export type ReportedGap = {
  id: string;
  subject: string;
  topicId?: string;
  text: string;
  by: Author;
  created: string;
  closed?: string;
};

export const CONTACT_ROLES = ['teacher', 'parents', 'class', 'other'] as const;

export type ContactRole = (typeof CONTACT_ROLES)[number];

export type Contact = {
  id: string;
  subject?: string;
  role: ContactRole;
  name: string;
  reach: string;
};

export type SourceNotesFile = {
  purposes: Record<string, string>;
  gaps: ReportedGap[];
  contacts: Contact[];
  rejected?: string[];
};

export const SHEET_FEEDBACK_REASONS = ['otherWay', 'looksDifferent', 'tooHard', 'tooEasy', 'unclear'] as const;

export type SheetFeedbackReason = (typeof SHEET_FEEDBACK_REASONS)[number];

export type NoteFeedback = {
  reason: SheetFeedbackReason;
  sheetId: string;
  code: string;
  n?: number;
  taskId?: string;
  question?: string;
  level?: number;
  photo?: string;
};

export type Note = {
  id: string;
  subject?: string;
  topicId?: string;
  text: string;
  by: NoteAuthor;
  feedback?: NoteFeedback;
  created: string;
  updated: string;
};
